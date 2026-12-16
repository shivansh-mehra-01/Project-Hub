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

    private static TeamChatMessageDto ToDto(TeamMessage m, string senderName, Guid callerId) =>
        new(
            m.Id,
            m.ProjectTeamId,
            m.SenderUserId,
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
            m.AttachmentSizeBytes
        );

    [HttpGet]
    public async Task<ActionResult<List<TeamChatMessageDto>>> GetMessages(Guid teamId, CancellationToken cancellationToken)
    {
        var (team, _, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return (ActionResult)error;

        var callerId = _tenantContext.UserId!.Value;
        var collegeId = _tenantContext.CollegeId!.Value;

        var rows = await _context.TeamMessages
            .AsNoTracking()
            .Include(m => m.SenderUser)
            .Where(m => m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted)
            .OrderBy(m => m.SentAtUtc)
            .ThenBy(m => m.CreatedAtUtc)
            .Take(200)
            .ToListAsync(cancellationToken);

        return Ok(rows.Select(m => ToDto(m, m.SenderUser?.FullName ?? "User", callerId)).ToList());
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
            SenderRoleLabel = roleLabel,
            Message = text,
            SentAtUtc = DateTime.UtcNow
        };

        await _context.TeamMessages.AddAsync(entity, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyTeamAsync(collegeId, team.Id, new TeamFormationRealtimeEvent
        {
            EventType = "TeamChatMessage",
            TeamId = team.Id,
            OccurredAtUtc = entity.SentAtUtc
        }, cancellationToken);

        return Ok(ToDto(entity, sender?.FullName ?? "User", callerId));
    }

    [HttpPost("upload")]
    [RequestSizeLimit(15_728_400)]
    public async Task<ActionResult<TeamChatMessageDto>> UploadAttachment(
        Guid teamId,
        IFormFile file,
        [FromForm] string? message,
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

        await _realtimeNotifier.NotifyTeamAsync(collegeId, team.Id, new TeamFormationRealtimeEvent
        {
            EventType = "TeamChatMessage",
            TeamId = team.Id,
            OccurredAtUtc = entity.SentAtUtc
        }, cancellationToken);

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

        if (msg == null || string.IsNullOrWhiteSpace(msg.AttachmentStorageKey))
        {
            return NotFound(new { message = "Attachment not found." });
        }

        var (stream, contentType, fileName) = await _fileStorage.GetFileAsync(msg.AttachmentStorageKey, cancellationToken);
        return File(stream, msg.AttachmentContentType ?? contentType, msg.AttachmentFileName ?? fileName);
    }

    [HttpPost("{messageId:guid}/pin")]
    public async Task<IActionResult> TogglePin(Guid teamId, Guid messageId, CancellationToken cancellationToken)
    {
        var (team, _, _, error) = await ResolveAuthorizedTeamAsync(teamId, cancellationToken);
        if (error != null) return error;

        var collegeId = _tenantContext.CollegeId!.Value;
        var msg = await _context.TeamMessages
            .FirstOrDefaultAsync(m => m.Id == messageId && m.CollegeId == collegeId && m.ProjectTeamId == team!.Id && !m.IsDeleted, cancellationToken);

        if (msg == null) return NotFound(new { message = "Message not found." });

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

        if (msg.SenderUserId != callerId && !isAssignedGuide)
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

public record TeamChatMessageDto(
    Guid Id,
    Guid TeamId,
    Guid SenderUserId,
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
    long? AttachmentSizeBytes
);

public record SendTeamChatMessageRequest(string Message);
