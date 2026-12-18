using System.Text.Json;

namespace ProjectHub.Application.Common;

public static class UserPreferencesHelper
{
    public static string? ExtractAvatarUrl(string? consolePreferencesJson)
    {
        if (string.IsNullOrWhiteSpace(consolePreferencesJson))
        {
            return null;
        }

        try
        {
            using var doc = JsonDocument.Parse(consolePreferencesJson);
            if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                doc.RootElement.TryGetProperty("avatarUrl", out var avatarProp) &&
                avatarProp.ValueKind == JsonValueKind.String)
            {
                var value = avatarProp.GetString()?.Trim();
                return string.IsNullOrWhiteSpace(value) ? null : value;
            }
        }
        catch
        {
            // Ignore malformed JSON preferences
        }

        return null;
    }
}
