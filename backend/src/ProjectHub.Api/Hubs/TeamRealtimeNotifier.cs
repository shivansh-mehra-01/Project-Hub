using Microsoft.AspNetCore.SignalR;

namespace ProjectHub.Api.Hubs;

public sealed record TeamFormationRealtimeEvent
{
    public string EventType { get; init; } = string.Empty;
    public Guid? TeamId { get; init; }
    public Guid? InvitationId { get; init; }
    public Guid? RequestId { get; init; }
    public string? Status { get; init; }
    public int? CurrentMemberCount { get; init; }
    public int? MaxTeamSize { get; init; }
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
}

public interface ITeamRealtimeNotifier
{
    Task NotifyUserAsync(Guid collegeId, Guid userId, TeamFormationRealtimeEvent evt, CancellationToken ct = default);
    Task NotifyUsersAsync(Guid collegeId, IEnumerable<Guid> userIds, TeamFormationRealtimeEvent evt, CancellationToken ct = default);
    Task NotifyTeamAsync(Guid collegeId, Guid teamId, TeamFormationRealtimeEvent evt, CancellationToken ct = default);
    Task NotifyExploreAsync(Guid collegeId, TeamFormationRealtimeEvent evt, CancellationToken ct = default);
}

public sealed class TeamRealtimeNotifier : ITeamRealtimeNotifier
{
    private const string ClientMethod = "TeamFormationEvent";
    private readonly IHubContext<TeamFormationHub> _hubContext;

    public TeamRealtimeNotifier(IHubContext<TeamFormationHub> hubContext)
    {
        _hubContext = hubContext;
    }

    public Task NotifyUserAsync(Guid collegeId, Guid userId, TeamFormationRealtimeEvent evt, CancellationToken ct = default)
        => _hubContext.Clients.Group(TeamFormationHub.UserGroup(collegeId, userId)).SendAsync(ClientMethod, evt, ct);

    public Task NotifyUsersAsync(Guid collegeId, IEnumerable<Guid> userIds, TeamFormationRealtimeEvent evt, CancellationToken ct = default)
    {
        var groups = userIds.Distinct().Select(uid => TeamFormationHub.UserGroup(collegeId, uid)).ToList();
        return groups.Count == 0
            ? Task.CompletedTask
            : _hubContext.Clients.Groups(groups).SendAsync(ClientMethod, evt, ct);
    }

    public Task NotifyTeamAsync(Guid collegeId, Guid teamId, TeamFormationRealtimeEvent evt, CancellationToken ct = default)
        => _hubContext.Clients.Group(TeamFormationHub.TeamGroup(collegeId, teamId)).SendAsync(ClientMethod, evt, ct);

    public Task NotifyExploreAsync(Guid collegeId, TeamFormationRealtimeEvent evt, CancellationToken ct = default)
        => _hubContext.Clients.Group(TeamFormationHub.ExploreGroup(collegeId)).SendAsync(ClientMethod, evt, ct);
}
