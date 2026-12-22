using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using ProjectHub.Application.Interfaces;

namespace ProjectHub.Infrastructure.Services;

/// <summary>
/// Sends push notifications via Expo Push API and automatically deactivates invalid tokens.
/// </summary>
public class ExpoPushNotificationService : IPushNotificationService
{
    private const string ExpoPushEndpoint = "https://exp.host/--/api/v2/push/send";
    private readonly IAppDbContext _context;
    private readonly HttpClient _httpClient;
    private readonly ILogger<ExpoPushNotificationService> _logger;

    public ExpoPushNotificationService(
        IAppDbContext context,
        HttpClient httpClient,
        ILogger<ExpoPushNotificationService> logger)
    {
        _context = context;
        _httpClient = httpClient;
        _logger = logger;
    }

    public Task SendToUserAsync(
        Guid userId,
        string title,
        string body,
        object? data = null,
        CancellationToken cancellationToken = default)
    {
        return SendToUsersAsync(new[] { userId }, title, body, data, cancellationToken);
    }

    public async Task SendToUsersAsync(
        IReadOnlyCollection<Guid> userIds,
        string title,
        string body,
        object? data = null,
        CancellationToken cancellationToken = default)
    {
        if (userIds.Count == 0)
        {
            return;
        }

        var activeTokens = await _context.DeviceTokens
            .Where(d => userIds.Contains(d.UserId) && d.IsActive)
            .ToListAsync(cancellationToken);

        if (activeTokens.Count == 0)
        {
            return;
        }

        // Batch up to 100 messages per Expo Push API limit
        foreach (var batch in activeTokens.Chunk(100))
        {
            var payload = batch.Select(t => new
            {
                to = t.Token,
                title,
                body,
                sound = "default",
                data
            }).ToArray();

            try
            {
                using var response = await _httpClient.PostAsJsonAsync(ExpoPushEndpoint, payload, cancellationToken);
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Expo push API returned HTTP {StatusCode}", (int)response.StatusCode);
                    continue;
                }

                using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
                if (!doc.RootElement.TryGetProperty("data", out var dataArray) ||
                    dataArray.ValueKind != JsonValueKind.Array)
                {
                    continue;
                }

                var deactivatedAny = false;
                var idx = 0;
                foreach (var item in dataArray.EnumerateArray())
                {
                    if (idx < batch.Length &&
                        item.TryGetProperty("status", out var statusEl) &&
                        string.Equals(statusEl.GetString(), "error", StringComparison.OrdinalIgnoreCase) &&
                        item.TryGetProperty("details", out var detailsEl) &&
                        detailsEl.TryGetProperty("error", out var errorEl) &&
                        string.Equals(errorEl.GetString(), "DeviceNotRegistered", StringComparison.OrdinalIgnoreCase))
                    {
                        batch[idx].IsActive = false;
                        deactivatedAny = true;
                    }
                    idx++;
                }

                if (deactivatedAny)
                {
                    await _context.SaveChangesAsync(cancellationToken);
                }
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _logger.LogWarning(ex, "Failed to dispatch Expo push notification batch.");
            }
        }
    }
}
