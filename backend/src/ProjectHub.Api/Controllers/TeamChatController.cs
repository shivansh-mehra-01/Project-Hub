using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectHub.Api.Hubs;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Entities;
using ProjectHub.Infrastructure.Persistence;

namespace ProjectHub.Api.Controllers;

/// <summary>
/// Private per-team chat strictly scoped to the team's active members and its assigned Faculty Guide.
/// HOD and Coordinator do not have access unless they are the team's assigned GuideUserId.
/// </summary>
[ApiController]
[Route("api/teams/{teamId:guid}/chat")]
[Authorize]
public class TeamChatController : ControllerBase
{
    private readonly ProjectHubDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly ITeamRealtimeNotifier _realtimeNotifier;
    private readonly IFileStorageService _fileStorage;

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".doc", ".docx", ".ppt", ".pptx", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".zip"
    };

    public TeamChatController(
        ProjectHubDbContext context,
        ITenantContext tenantContext,
        ITeamRealtimeNotifier realtimeNotifier,
        IFileStorageService fileStorage)
    {
        _context = context;
        _tenantContext = tenantContext;
        _realtimeNotifier = realtimeNotifier;
        _fileStorage = fileStorage;
    }

    private async Task<(ProjectTeam? Team, bool IsAssignedGuide, bool IsTeamLead, IActionResult? Error)> ResolveAuthorizedTeamAsync(
        Guid teamId,
        CancellationToken cancellationToken)
    {
        if (_tenantContext.IsSuperAdmin || !_tenantContext.CollegeId.HasValue || !_tenantContext.UserId.HasValue)
        {
            return (null, false, false, StatusCode(StatusCodes.Status403Forbidden, new
            {
                message = "Private team chat is strictly limited to the team's members and assigned faculty guide."
            }));
        }

        var collegeId = _tenantContext.CollegeId.Value;
        var callerId = _tenantContext.UserId.Value;

        var team = await _context.ProjectTeams
            .Include(t => t.Members.Where(m => m.IsActive && !m.IsDeleted))
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, cancellationToken);

        if (team == null)
        {
            return (null, false, false, NotFound(new { message = "Project team not found." }));
        }

        var isAssignedGuide = team.GuideUserId.HasValue && team.GuideUserId.Value == callerId;
        var activeMember = team.Members.FirstOrDefault(m => m.UserId == callerId);

        if (!isAssignedGuide && activeMember == null)
        {
            return (null, false, false, StatusCode(StatusCodes.Status403Forbidden, new
            {
                message = "Private team chat is strictly limited to this team's active members and its assigned faculty guide."
            }));
        }

        if (!team.GuideUserId.HasValue)
        {
            return (null, false, false, BadRequest(new
            {
                message = "Team chat becomes available once a faculty guide is assigned to this team."
            }));
        }

        return (team, isAssignedGuide, activeMember?.IsTeamLead == true, null);
    }

    private static TeamChatMessageDto ToDto(TeamMessage m, string senderName, Guid callerId, string? senderAvatarUrl = null) =>
        new(
            m.Id,
            m.ProjectTeamId,
            m.SenderUserId,
            m.RecipientUserId,
            senderName,
            m.SenderRoleLabel,
            m.SenderUserId == callerId,
            m.Message,
            m.SentAtUtc,
            m.IsPinned,
            m.PinnedAtUtc,
            !string.IsNullOrWhiteSpace(m.AttachmentStorageKey),
            m.AttachmentFileName,
            m.AttachmentContentType,
            m.AttachmentSizeBytes,
            senderAvatarUrl
        );

    private static bool IsValidTeamRecipient(ProjectTeam team, Guid callerId, Guid recipientUserId)
    {
        if (recipientUserId == callerId) return false;
        if (team.GuideUserId.HasValue && team.GuideUserId.Value == recipientUserId) return true;
        return team.Members.Any(m => m.IsActive && !m.IsDeleted && m.UserId == recipientUserId);
    }

    [HttpGet("participants")]
    public async Task<ActionResult<List<TeamChatParticipantDto>>> GetParticipants(Guid teamId, CancellationToken cancellationToken)
    {
        var (team, _, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return (ActionResult)error;

        var callerId = _tenantContext.UserId!.Value;
        var collegeId = _tenantContext.CollegeId!.Value;

        var userIds = new List<Guid>();
        if (team!.GuideUserId.HasValue && team.GuideUserId.Value != callerId)
            userIds.Add(team.GuideUserId.Value);

        foreach (var m in team.Members.Where(m => m.IsActive && !m.IsDeleted && m.UserId != callerId))
        {
            if (!userIds.Contains(m.UserId)) userIds.Add(m.UserId);
        }

        var users = await _context.Users
            .AsNoTracking()
            .Where(u => u.CollegeId == collegeId && userIds.Contains(u.Id) && !u.IsDeleted)
            .Select(u => new { u.Id, u.FullName, u.ConsolePreferencesJson })
            .ToDictionaryAsync(u => u.Id, cancellationToken);

        var result = new List<TeamChatParticipantDto>();
        if (team.GuideUserId.HasValue && team.GuideUserId.Value != callerId && users.TryGetValue(team.GuideUserId.Value, out var gUser))
        {
            result.Add(new TeamChatParticipantDto(
                team.GuideUserId.Value,
                gUser.FullName,
                "Faculty Guide",
                ProjectHub.Application.Common.UserPreferencesHelper.ExtractAvatarUrl(gUser.ConsolePreferencesJson)));
        }

        foreach (var m in team.Members.Where(m => m.IsActive && !m.IsDeleted && m.UserId != callerId).OrderByDescending(m => m.IsTeamLead))
        {
            if (users.TryGetValue(m.UserId, out var mUser))
            {
                result.Add(new TeamChatParticipantDto(
                    m.UserId,
                    mUser.FullName,
                    m.IsTeamLead ? "Team Lead" : "Team Member",
                    ProjectHub.Application.Common.UserPreferencesHelper.ExtractAvatarUrl(mUser.ConsolePreferencesJson)));
            }
        }

        return Ok(result);
    }

    [HttpGet("activity")]
    public async Task<ActionResult<TeamChatActivityDto>> GetActivity(
        Guid teamId,
        CancellationToken cancellationToken)
    {
        var (team, _, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return (ActionResult)error;

        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var groupLastRaw = await _context.TeamMessages
            .AsNoTracking()
            .Where(m => m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted
                        && m.RecipientUserId == null && m.SenderUserId != callerId)
            .MaxAsync(m => (DateTime?)m.SentAtUtc, cancellationToken);

        var directLastRaw = await _context.TeamMessages
            .AsNoTracking()
            .Where(m => m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted
                        && m.RecipientUserId == callerId && m.SenderUserId != callerId)
            .GroupBy(m => m.SenderUserId)
            .Select(g => new { SenderUserId = g.Key, LastSentAtUtc = g.Max(x => x.SentAtUtc) })
            .ToListAsync(cancellationToken);

        var groupLast = groupLastRaw.HasValue
            ? DateTime.SpecifyKind(groupLastRaw.Value, DateTimeKind.Utc)
            : (DateTime?)null;
        var directLast = directLastRaw.ToDictionary(
            x => x.SenderUserId,
            x => DateTime.SpecifyKind(x.LastSentAtUtc, DateTimeKind.Utc));

        return Ok(new TeamChatActivityDto(groupLast, directLast));
    }

    [HttpGet]
    public async Task<ActionResult<List<TeamChatMessageDto>>> GetMessages(
        Guid teamId,
        [FromQuery] Guid? recipientUserId,
        CancellationToken cancellationToken)
    {
        var (team, _, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return (ActionResult)error;

        var callerId = _tenantContext.UserId!.Value;
        var collegeId = _tenantContext.CollegeId!.Value;

        if (recipientUserId.HasValue && !IsValidTeamRecipient(team!, callerId, recipientUserId.Value))
        {
            return BadRequest(new { message = "Selected recipient is not an active participant of this team." });
        }

        var query = _context.TeamMessages
            .AsNoTracking()
            .Include(m => m.SenderUser)
            .Where(m => m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted);

        if (recipientUserId.HasValue)
        {
            var peerId = recipientUserId.Value;
            query = query.Where(m =>
                (m.SenderUserId == callerId && m.RecipientUserId == peerId) ||
                (m.SenderUserId == peerId && m.RecipientUserId == callerId));
        }
        else
        {
            query = query.Where(m => m.RecipientUserId == null);
        }

        var rows = await query
            .OrderBy(m => m.SentAtUtc)
            .ThenBy(m => m.CreatedAtUtc)
            .Take(200)
            .ToListAsync(cancellationToken);

        return Ok(rows.Select(m => ToDto(
            m,
            m.SenderUser?.FullName ?? "User",
            callerId,
            ProjectHub.Application.Common.UserPreferencesHelper.ExtractAvatarUrl(m.SenderUser?.ConsolePreferencesJson))).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<TeamChatMessageDto>> SendMessage(
        Guid teamId,
        [FromBody] SendTeamChatMessageRequest request,
        CancellationToken cancellationToken)
    {
        var (team, isAssignedGuide, isTeamLead, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return (ActionResult)error;

        var text = request.Message?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(text))
        {
            return BadRequest(new { message = "Message cannot be empty." });
        }
        if (text.Length > 2000)
        {
            return BadRequest(new { message = "Message cannot exceed 2000 characters." });
        }

        var callerId = _tenantContext.UserId!.Value;
        var collegeId = _tenantContext.CollegeId!.Value;

        if (request.RecipientUserId.HasValue && !IsValidTeamRecipient(team!, callerId, request.RecipientUserId.Value))
        {
            return BadRequest(new { message = "Selected recipient is not an active participant of this team." });
        }

        var sender = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == callerId && u.CollegeId == collegeId && !u.IsDeleted, cancellationToken);

        var roleLabel = isAssignedGuide
            ? "Faculty Guide"
            : isTeamLead
                ? "Team Lead"
                : "Team Member";

        var entity = new TeamMessage
        {
            CollegeId = collegeId,
            ProjectTeamId = team!.Id,
            SenderUserId = callerId,
            RecipientUserId = request.RecipientUserId,
            SenderRoleLabel = roleLabel,
            Message = text,
            SentAtUtc = DateTime.UtcNow
        };

        await _context.TeamMessages.AddAsync(entity, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        var rtEvent = new TeamFormationRealtimeEvent
        {
            EventType = "TeamChatMessage",
            TeamId = team.Id,
            RequestId = callerId,
            Status = request.RecipientUserId.HasValue ? "DM" : "GROUP",
            OccurredAtUtc = entity.SentAtUtc
        };
        if (request.RecipientUserId.HasValue)
            await _realtimeNotifier.NotifyUserAsync(collegeId, request.RecipientUserId.Value, rtEvent, cancellationToken);
        else
            await _realtimeNotifier.NotifyTeamAsync(collegeId, team.Id, rtEvent, cancellationToken);

        return Ok(ToDto(entity, sender?.FullName ?? "User", callerId));
    }

    [HttpPost("upload")]
    [RequestSizeLimit(15_728_400)]
    public async Task<ActionResult<TeamChatMessageDto>> UploadAttachment(
        Guid teamId,
        IFormFile file,
        [FromForm] string? message,
        [FromForm] Guid? recipientUserId,
        CancellationToken cancellationToken)
    {
        var (team, isAssignedGuide, isTeamLead, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return (ActionResult)error;

        if (file == null || file.Length == 0)
        {
            return BadRequest(new { message = "Please select a valid file to attach." });
        }
        if (file.Length > 15 * 1024 * 1024)
        {
            return BadRequest(new { message = "Attachment size must be 15 MB or less." });
        }

        var ext = Path.GetExtension(file.FileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
        {
            return BadRequest(new { message = "Allowed file types: PDF, DOC/DOCX, PPT/PPTX, PNG, JPG, WEBP, TXT, ZIP." });
        }

        var callerId = _tenantContext.UserId!.Value;
        var collegeId = _tenantContext.CollegeId!.Value;

        if (recipientUserId.HasValue && !IsValidTeamRecipient(team!, callerId, recipientUserId.Value))
        {
            return BadRequest(new { message = "Selected recipient is not an active participant of this team." });
        }

        var sender = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == callerId && u.CollegeId == collegeId && !u.IsDeleted, cancellationToken);

        await using var stream = file.OpenReadStream();
        var stored = await _fileStorage.SaveFileAsync(collegeId, team!.Id, "team-chat", file.FileName, stream, cancellationToken);

        var roleLabel = isAssignedGuide
            ? "Faculty Guide"
            : isTeamLead
                ? "Team Lead"
                : "Team Member";

        var caption = message?.Trim() ?? string.Empty;
        if (caption.Length > 2000) caption = caption[..2000];

        var entity = new TeamMessage
        {
            CollegeId = collegeId,
            ProjectTeamId = team.Id,
            SenderUserId = callerId,
            RecipientUserId = recipientUserId,
            SenderRoleLabel = roleLabel,
            Message = caption,
            SentAtUtc = DateTime.UtcNow,
            AttachmentStorageKey = stored.StorageKey,
            AttachmentFileName = Path.GetFileName(file.FileName),
            AttachmentContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
            AttachmentSizeBytes = file.Length
        };

        await _context.TeamMessages.AddAsync(entity, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        var rtEvent = new TeamFormationRealtimeEvent
        {
            EventType = "TeamChatMessage",
            TeamId = team.Id,
            RequestId = callerId,
            Status = recipientUserId.HasValue ? "DM" : "GROUP",
            OccurredAtUtc = entity.SentAtUtc
        };
        if (recipientUserId.HasValue)
            await _realtimeNotifier.NotifyUserAsync(collegeId, recipientUserId.Value, rtEvent, cancellationToken);
        else
            await _realtimeNotifier.NotifyTeamAsync(collegeId, team.Id, rtEvent, cancellationToken);

        return Ok(ToDto(entity, sender?.FullName ?? "User", callerId));
    }

    [HttpGet("{messageId:guid}/attachment")]
    public async Task<IActionResult> DownloadAttachment(Guid teamId, Guid messageId, CancellationToken cancellationToken)
    {
        var (team, _, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return error;

        var collegeId = _tenantContext.CollegeId!.Value;
        var msg = await _context.TeamMessages
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Id == messageId && m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted, cancellationToken);

        var callerId = _tenantContext.UserId!.Value;
        if (msg == null || string.IsNullOrWhiteSpace(msg.AttachmentStorageKey))
        {
            return NotFound(new { message = "Attachment not found." });
        }
        if (msg.RecipientUserId.HasValue && msg.SenderUserId != callerId && msg.RecipientUserId.Value != callerId)
        {
            return Forbid();
        }

        var (stream, contentType, fileName) = await _fileStorage.GetFileAsync(msg.AttachmentStorageKey, cancellationToken);
        return File(stream, msg.AttachmentContentType ?? contentType, msg.AttachmentFileName ?? fileName);
    }

    [HttpPost("{messageId:guid}/pin")]
    public async Task<IActionResult> TogglePin(Guid teamId, Guid messageId, CancellationToken cancellationToken)
    {
        var (team, _, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return error;

        var callerId = _tenantContext.UserId!.Value;
        var collegeId = _tenantContext.CollegeId!.Value;
        var msg = await _context.TeamMessages
            .FirstOrDefaultAsync(m => m.Id == messageId && m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted, cancellationToken);

        if (msg == null) return NotFound(new { message = "Message not found." });
        if (msg.RecipientUserId.HasValue && msg.SenderUserId != callerId && msg.RecipientUserId.Value != callerId)
            return Forbid();

        msg.IsPinned = !msg.IsPinned;
        msg.PinnedAtUtc = msg.IsPinned ? DateTime.UtcNow : null;
        await _context.SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyTeamAsync(collegeId, team!.Id, new TeamFormationRealtimeEvent
        {
            EventType = "TeamChatMessage",
            TeamId = team.Id,
            OccurredAtUtc = DateTime.UtcNow
        }, cancellationToken);

        return Ok(new { success = true, isPinned = msg.IsPinned });
    }

    [HttpDelete("{messageId:guid}")]
    public async Task<IActionResult> DeleteMessage(Guid teamId, Guid messageId, CancellationToken cancellationToken)
    {
        var (team, isAssignedGuide, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return error;

        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var msg = await _context.TeamMessages
            .FirstOrDefaultAsync(m => m.Id == messageId && m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted, cancellationToken);

        if (msg == null) return NotFound(new { message = "Message not found." });

        if (msg.RecipientUserId.HasValue && msg.SenderUserId != callerId && msg.RecipientUserId.Value != callerId)
            return Forbid();

        if (msg.SenderUserId != callerId && (!isAssignedGuide || msg.RecipientUserId.HasValue))
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "You can only delete your own messages (or the Faculty Guide can moderate)." });
        }

        if (!string.IsNullOrWhiteSpace(msg.AttachmentStorageKey))
        {
            try { await _fileStorage.DeleteFileAsync(msg.AttachmentStorageKey, cancellationToken); } catch { }
        }

        msg.IsDeleted = true;
        msg.IsPinned = false;
        await _context.SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyTeamAsync(collegeId, team!.Id, new TeamFormationRealtimeEvent
        {
            EventType = "TeamChatMessage",
            TeamId = team.Id,
            OccurredAtUtc = DateTime.UtcNow
        }, cancellationToken);

        return Ok(new { success = true });
    }
}

public record TeamChatParticipantDto(
    Guid UserId,
    string FullName,
    string RoleLabel,
    string? AvatarUrl = null
);

public record TeamChatMessageDto(
    Guid Id,
    Guid TeamId,
    Guid SenderUserId,
    Guid? RecipientUserId,
    string SenderName,
    string SenderRoleLabel,
    bool IsMine,
    string Message,
    DateTime SentAtUtc,
    bool IsPinned,
    DateTime? PinnedAtUtc,
    bool HasAttachment,
    string? AttachmentFileName,
    string? AttachmentContentType,
    long? AttachmentSizeBytes,
    string? SenderAvatarUrl = null
);

public record SendTeamChatMessageRequest(string Message, Guid? RecipientUserId = null);

public record TeamChatActivityDto(
    DateTime? GroupLastSentAtUtc,
    Dictionary<Guid, DateTime> DirectLastSentAtBySender
);
