namespace ProjectHub.Application.Interfaces;

/// <summary>
/// Dispatches push notifications to registered mobile/web device tokens.
/// </summary>
public interface IPushNotificationService
{
    Task SendToUserAsync(
        Guid userId,
        string title,
        string body,
        object? data = null,
        CancellationToken cancellationToken = default);

    Task SendToUsersAsync(
        IReadOnlyCollection<Guid> userIds,
        string title,
        string body,
        object? data = null,
        CancellationToken cancellationToken = default);
}
