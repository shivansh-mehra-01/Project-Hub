using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Entities;

namespace ProjectHub.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DevicesController : ControllerBase
{
    private readonly IAppDbContext _context;
    private readonly ITenantContext _tenantContext;

    public DevicesController(IAppDbContext context, ITenantContext tenantContext)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    public sealed class RegisterDeviceRequest
    {
        public string Token { get; set; } = string.Empty;
        public string Platform { get; set; } = string.Empty;
        public string? DeviceId { get; set; }
        public string? AppVersion { get; set; }
    }

    public sealed class UnregisterDeviceRequest
    {
        public string Token { get; set; } = string.Empty;
    }

    private Guid? GetCurrentUserId()
    {
        var sub = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value;
        return Guid.TryParse(sub, out var guid) ? guid : null;
    }

    /// <summary>
    /// Registers or refreshes a push notification token for the currently signed-in user.
    /// </summary>
    [HttpPost("register")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Register(
        [FromBody] RegisterDeviceRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
        {
            return Unauthorized();
        }

        var token = request.Token?.Trim();
        var platform = request.Platform?.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(token) || token.Length > 512)
        {
            return BadRequest(new { message = "A valid device push token is required." });
        }

        if (platform is not ("ios" or "android" or "web"))
        {
            return BadRequest(new { message = "Platform must be 'ios', 'android', or 'web'." });
        }

        var now = DateTime.UtcNow;

        // Deactivate any previous account's active row on this physical device token (shared-phone privacy)
        var staleOtherOwners = await _context.DeviceTokens
            .Where(d => d.Token == token && d.UserId != userId.Value && d.IsActive)
            .ToListAsync(cancellationToken);
        foreach (var stale in staleOtherOwners)
        {
            stale.IsActive = false;
            stale.LastSeenAtUtc = now;
        }

        var existing = await _context.DeviceTokens
            .FirstOrDefaultAsync(d => d.UserId == userId.Value && d.Token == token, cancellationToken);

        if (existing != null)
        {
            existing.Platform = platform;
            existing.DeviceId = request.DeviceId?.Trim();
            existing.AppVersion = request.AppVersion?.Trim();
            existing.IsActive = true;
            existing.LastSeenAtUtc = now;
        }
        else
        {
            _context.DeviceTokens.Add(new DeviceToken
            {
                UserId = userId.Value,
                CollegeId = _tenantContext.CollegeId ?? Guid.Empty,
                Token = token,
                Platform = platform,
                DeviceId = request.DeviceId?.Trim(),
                AppVersion = request.AppVersion?.Trim(),
                IsActive = true,
                CreatedAtUtc = now,
                LastSeenAtUtc = now
            });
        }

        await _context.SaveChangesAsync(cancellationToken);
        return Ok(new { registered = true });
    }

    /// <summary>
    /// Deactivates a push notification token when the user signs out of a device.
    /// </summary>
    [HttpPost("unregister")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> Unregister(
        [FromBody] UnregisterDeviceRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
        {
            return Unauthorized();
        }

        var token = request.Token?.Trim();
        if (!string.IsNullOrWhiteSpace(token))
        {
            var existing = await _context.DeviceTokens
                .FirstOrDefaultAsync(d => d.UserId == userId.Value && d.Token == token, cancellationToken);

            if (existing != null)
            {
                existing.IsActive = false;
                existing.LastSeenAtUtc = DateTime.UtcNow;
                await _context.SaveChangesAsync(cancellationToken);
            }
        }

        return Ok(new { unregistered = true });
    }
}
