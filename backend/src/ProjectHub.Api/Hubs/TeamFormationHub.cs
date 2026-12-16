using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using ProjectHub.Infrastructure.Persistence;

namespace ProjectHub.Api.Hubs;

[Authorize]
public class TeamFormationHub : Hub
{
    private readonly ProjectHubDbContext _context;

    public TeamFormationHub(ProjectHubDbContext context)
    {
        _context = context;
    }

    public static string UserGroup(Guid collegeId, Guid userId) => $"college:{collegeId}:user:{userId}";
    public static string ExploreGroup(Guid collegeId) => $"college:{collegeId}:explore";
    public static string TeamGroup(Guid collegeId, Guid teamId) => $"college:{collegeId}:team:{teamId}";

    private (Guid CollegeId, Guid UserId)? GetIdentity()
    {
        var user = Context.User;
        if (user == null) return null;

        var collegeRaw = user.FindFirst("college_id")?.Value;
        var userRaw = user.FindFirst(ClaimTypes.NameIdentifier)?.Value
                      ?? user.FindFirst("sub")?.Value
                      ?? user.FindFirst("user_id")?.Value;

        if (!Guid.TryParse(collegeRaw, out var collegeId) || !Guid.TryParse(userRaw, out var userId))
            return null;

        return (collegeId, userId);
    }

    public override async Task OnConnectedAsync()
    {
        var identity = GetIdentity();
        if (identity == null)
        {
            Context.Abort();
            return;
        }

        var (collegeId, userId) = identity.Value;
        await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(collegeId, userId));

        var role = Context.User?.FindFirst(ClaimTypes.Role)?.Value ?? Context.User?.FindFirst("role")?.Value;
        if (string.Equals(role, "Student", StringComparison.OrdinalIgnoreCase))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, ExploreGroup(collegeId));
        }

        var myTeamIds = await _context.TeamMembers
            .AsNoTracking()
            .Where(m => m.CollegeId == collegeId && m.UserId == userId && m.IsActive && !m.IsDeleted)
            .Select(m => m.ProjectTeamId)
            .ToListAsync();

        var mentoredTeamIds = await _context.ProjectTeams
            .AsNoTracking()
            .Where(t => t.CollegeId == collegeId && t.GuideUserId == userId && !t.IsDeleted)
            .Select(t => t.Id)
            .ToListAsync();

        foreach (var teamId in myTeamIds.Concat(mentoredTeamIds).Distinct())
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, TeamGroup(collegeId, teamId));
        }

        await base.OnConnectedAsync();
    }

    public async Task SubscribeTeam(Guid teamId)
    {
        var identity = GetIdentity();
        if (identity == null) throw new HubException("Unauthorized.");

        var (collegeId, userId) = identity.Value;
        var isMember = await _context.TeamMembers
            .AsNoTracking()
            .AnyAsync(m => m.CollegeId == collegeId && m.ProjectTeamId == teamId && m.UserId == userId && m.IsActive && !m.IsDeleted);

        var isAssignedGuide = await _context.ProjectTeams
            .AsNoTracking()
            .AnyAsync(t => t.CollegeId == collegeId && t.Id == teamId && t.GuideUserId == userId && !t.IsDeleted);

        if (!isMember && !isAssignedGuide)
            throw new HubException("Forbidden: you are not an active member or assigned guide of this team.");

        await Groups.AddToGroupAsync(Context.ConnectionId, TeamGroup(collegeId, teamId));
    }
}
