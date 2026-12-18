using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectHub.Api.Authorization;
using ProjectHub.Api.Hubs;
using ProjectHub.Application.Common.Models;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;

namespace ProjectHub.Api.Controllers;

[ApiController]
[Route("api/dynamic-eval")]
public class DynamicEvaluationController : ControllerBase
{
    private readonly ProjectHubDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IFileStorageService _fileStorage;
    private readonly ITeamRealtimeNotifier _realtimeNotifier;

    public DynamicEvaluationController(
        ProjectHubDbContext context,
        ITenantContext tenantContext,
        IFileStorageService fileStorage,
        ITeamRealtimeNotifier realtimeNotifier)
    {
        _context = context;
        _tenantContext = tenantContext;
        _fileStorage = fileStorage;
        _realtimeNotifier = realtimeNotifier;
    }

    // -------------------------------------------------------------------------
    // 1. Track Evaluation Plan (Auto-seeds default 3-phase template if empty)
    // -------------------------------------------------------------------------

    [HttpGet("tracks/{trackId:guid}/plan")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<ActionResult<TrackEvaluationPlanDto>> GetTrackPlan(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project track not found." });

        var phases = await _context.TrackEvaluationPhases
            .Include(p => p.Criteria.Where(c => !c.IsDeleted).OrderBy(c => c.OrderIndex))
            .Where(p => p.CollegeId == collegeId && p.AcademicTrackId == track.Id && !p.IsDeleted)
            .OrderBy(p => p.OrderIndex)
            .ToListAsync(ct);
        return Ok(MapPlanDto(track, phases));
    }

    [HttpPut("tracks/{trackId:guid}/plan")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<ActionResult<TrackEvaluationPlanDto>> SaveTrackPlan(
        Guid trackId,
        [FromBody] SaveTrackEvaluationPlanRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project track not found." });

        var isHodOrAdmin = _tenantContext.Role == UserRole.HOD || _tenantContext.IsSuperAdmin || _tenantContext.Role == UserRole.CollegeAdmin;
        var isCoordinator = _tenantContext.IsProjectCoordinator || track.CoordinatorUserId == callerId;
        if (!isHodOrAdmin && !isCoordinator)
        {
            return Forbid();
        }

        if (request.Phases == null || request.Phases.Count == 0)
        {
            return BadRequest(new { message = "At least one evaluation phase is required." });
        }

        for (int idx = 0; idx < request.Phases.Count; idx++)
        {
            var p = request.Phases[idx];
            if (string.IsNullOrWhiteSpace(p.Name) || p.Name.Trim().Length < 2)
                return BadRequest(new { message = $"Stage {idx + 1} must have a valid title (min 2 characters)." });
            if (!p.StartDateUtc.HasValue || !p.DueDateUtc.HasValue)
                return BadRequest(new { message = $"Stage '{p.Name}': Both Start Date and End/Due Date are required." });
            if (p.DueDateUtc.Value.Date <= p.StartDateUtc.Value.Date)
                return BadRequest(new { message = $"Stage '{p.Name}': End/Due date must be after Start date." });
            if (idx > 0 && request.Phases[idx - 1].StartDateUtc.HasValue && p.StartDateUtc.Value.Date < request.Phases[idx - 1].StartDateUtc!.Value.Date)
                return BadRequest(new { message = $"Stage '{p.Name}': Start date cannot be earlier than the previous stage's Start date." });
            if (p.Deliverables != null)
            {
                foreach (var d in p.Deliverables)
                {
                    if (string.IsNullOrWhiteSpace(d.Title))
                        return BadRequest(new { message = $"Every deliverable item in '{p.Name}' must have a title." });
                }
            }
            if (p.IsGraded)
            {
                if (p.Criteria == null || p.Criteria.Count == 0)
                    return BadRequest(new { message = $"Graded stage '{p.Name}' must have at least one scoring criterion." });
                foreach (var c in p.Criteria)
                {
                    if (string.IsNullOrWhiteSpace(c.Title) || c.MaxMarks <= 0)
                        return BadRequest(new { message = $"Every criterion in '{p.Name}' needs a title and positive max marks." });
                }
            }
        }

        var existingPhaseIds = await _context.TrackEvaluationPhases
            .Where(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId && !p.IsDeleted)
            .Select(p => p.Id)
            .ToListAsync(ct);

        var hasLockedScores = existingPhaseIds.Count > 0 && await _context.TeamPhaseScores
            .AnyAsync(s => s.CollegeId == collegeId && existingPhaseIds.Contains(s.PhaseId) && s.IsLocked && !s.IsDeleted, ct);
        if (hasLockedScores)
        {
            return Conflict(new { message = "Cannot restructure evaluation phases after locked marks have already been submitted." });
        }

        var oldPhases = await _context.TrackEvaluationPhases
            .Include(p => p.Criteria)
            .Where(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId && !p.IsDeleted)
            .ToListAsync(ct);

        foreach (var old in oldPhases)
        {
            old.IsDeleted = true;
            foreach (var c in old.Criteria) c.IsDeleted = true;
        }

        var newPhases = new List<TrackEvaluationPhase>();
        for (int i = 0; i < request.Phases.Count; i++)
        {
            var pIn = request.Phases[i];
            var deliverables = (pIn.Deliverables ?? new List<StageDeliverableItemDto>())
                .Where(d => !string.IsNullOrWhiteSpace(d.Title))
                .Select(d => new StageDeliverableItemDto
                {
                    Id = string.IsNullOrWhiteSpace(d.Id) ? Guid.NewGuid().ToString("N") : d.Id.Trim(),
                    Title = d.Title.Trim(),
                    Kind = string.Equals(d.Kind, "Link", StringComparison.OrdinalIgnoreCase) ? "Link" : "File",
                    AllowedFormats = string.IsNullOrWhiteSpace(d.AllowedFormats) ? "pdf" : d.AllowedFormats.Trim().ToLowerInvariant(),
                    IsRequired = d.IsRequired,
                })
                .ToList();

            var firstFile = deliverables.FirstOrDefault(d => d.Kind == "File");
            var firstItem = deliverables.FirstOrDefault();
            var hasDeliverables = deliverables.Count > 0 || pIn.RequiresDeliverable;

            var phase = new TrackEvaluationPhase
            {
                CollegeId = collegeId,
                AcademicTrackId = trackId,
                OrderIndex = i + 1,
                Name = pIn.Name.Trim(),
                EvaluatorType = string.Equals(pIn.EvaluatorType, "VivaPanel", StringComparison.OrdinalIgnoreCase)
                    ? PhaseEvaluatorType.VivaPanel
                    : PhaseEvaluatorType.FacultyGuide,
                IsGraded = pIn.IsGraded,
                RequiresDeliverable = hasDeliverables,
                DeliverableLabel = deliverables.Count > 0
                    ? string.Join(", ", deliverables.Select(d => d.Title))
                    : (pIn.RequiresDeliverable
                        ? (string.IsNullOrWhiteSpace(pIn.DeliverableLabel) ? $"{pIn.Name.Trim()} File" : pIn.DeliverableLabel.Trim())
                        : null),
                AllowedFileTypes = firstFile?.AllowedFormats ?? (string.IsNullOrWhiteSpace(pIn.AllowedFileTypes) ? "pdf,ppt,pptx" : pIn.AllowedFileTypes.Trim().ToLowerInvariant()),
                DeliverablesJson = deliverables.Count > 0
                    ? System.Text.Json.JsonSerializer.Serialize(deliverables)
                    : null,
                StartDateUtc = pIn.StartDateUtc,
                DueDateUtc = pIn.DueDateUtc,
            };

            if (pIn.IsGraded && pIn.Criteria != null)
            {
                for (int j = 0; j < pIn.Criteria.Count; j++)
                {
                    var cIn = pIn.Criteria[j];
                    phase.Criteria.Add(new TrackEvaluationCriterion
                    {
                        CollegeId = collegeId,
                        OrderIndex = j + 1,
                        Title = cIn.Title.Trim(),
                        MaxMarks = cIn.MaxMarks,
                        ScoringType = string.Equals(cIn.ScoringType, "Individual", StringComparison.OrdinalIgnoreCase)
                            ? CriterionScoringType.Individual
                            : CriterionScoringType.Team,
                    });
                }
            }

            newPhases.Add(phase);
        }

        await _context.TrackEvaluationPhases.AddRangeAsync(newPhases, ct);
        await _context.SaveChangesAsync(ct);

        return Ok(MapPlanDto(track, newPhases));
    }

    // -------------------------------------------------------------------------
    // 2. Student Phase Submissions & Published Scores
    // -------------------------------------------------------------------------

    [HttpGet("student/phases")]
    [Authorize(Policy = ProjectHubPolicies.StudentOrLead)]
    public async Task<ActionResult<List<TeamPhaseStatusDto>>> GetStudentPhases(CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var studentId = _tenantContext.UserId!.Value;

        var team = await _context.TeamMembers
            .Include(m => m.ProjectTeam)
                .ThenInclude(t => t!.AcademicTrack)
            .Where(m => m.UserId == studentId && m.IsActive && !m.IsDeleted &&
                        m.ProjectTeam != null && !m.ProjectTeam.IsDeleted &&
                        m.ProjectTeam.Status != ProjectStatus.Archived)
            .Select(m => m.ProjectTeam!)
            .FirstOrDefaultAsync(ct);

        if (team == null) return Ok(new List<TeamPhaseStatusDto>());

        var phases = await EnsureDefaultPhasesAsync(collegeId, team.AcademicTrackId, ct);
        var showScores = team.AcademicTrack?.ResultsPublished ?? false;

        return Ok(await BuildTeamPhaseStatusesAsync(collegeId, team, phases, callerId: studentId, isStudentCaller: true, includeScores: showScores, ct));
    }

    [HttpPost("student/phases/{phaseId:guid}/submit")]
    [Authorize(Policy = ProjectHubPolicies.StudentOrLead)]
    [RequestSizeLimit(26_214_400)]
    public async Task<ActionResult<TeamPhaseSubmissionDto>> SubmitPhaseDeliverable(
        Guid phaseId,
        IFormFile file,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var studentId = _tenantContext.UserId!.Value;

        if (file == null || file.Length == 0)
            return BadRequest(new { message = "Please select a valid file to upload." });
        if (file.Length > 25 * 1024 * 1024)
            return BadRequest(new { message = "File size must be 25 MB or less." });

        var team = await _context.TeamMembers
            .Include(m => m.ProjectTeam)
            .Where(m => m.UserId == studentId && m.IsActive && !m.IsDeleted &&
                        m.ProjectTeam != null && !m.ProjectTeam.IsDeleted &&
                        m.ProjectTeam.Status != ProjectStatus.Archived)
            .Select(m => m.ProjectTeam!)
            .FirstOrDefaultAsync(ct);

        if (team == null)
            return BadRequest(new { message = "You must belong to an active project team." });

        var phase = await _context.TrackEvaluationPhases
            .FirstOrDefaultAsync(p => p.Id == phaseId && p.CollegeId == collegeId && p.AcademicTrackId == team.AcademicTrackId && !p.IsDeleted, ct);
        if (phase == null)
            return NotFound(new { message = "Evaluation phase not found for your track." });

        var ext = Path.GetExtension(file.FileName).TrimStart('.').ToLowerInvariant();
        var allowed = phase.AllowedFileTypes.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (allowed.Length > 0 && !allowed.Contains(ext))
            return BadRequest(new { message = $"Allowed file types for this phase: {phase.AllowedFileTypes.ToUpperInvariant()}." });

        if (!phase.RequiresDeliverable)
        {
            return BadRequest(new { message = $"Stage '{phase.Name}' does not require deliverables." });
        }

        if (phase.StartDateUtc.HasValue && DateTime.UtcNow < phase.StartDateUtc.Value)
        {
            return BadRequest(new { message = $"Deliverable submission for '{phase.Name}' has not opened yet (opens {phase.StartDateUtc.Value:dd MMM yyyy})." });
        }

        if (phase.DueDateUtc.HasValue && DateTime.UtcNow > phase.DueDateUtc.Value)
        {
            return BadRequest(new { message = $"Deliverable deadline for '{phase.Name}' has passed ({phase.DueDateUtc.Value:dd MMM yyyy})." });
        }

        var existing = await _context.TeamPhaseSubmissions
            .FirstOrDefaultAsync(s => s.CollegeId == collegeId && s.ProjectTeamId == team.Id && s.PhaseId == phase.Id && !s.IsDeleted, ct);

        if (existing != null && existing.Status == PhaseSubmissionStatus.Approved)
        {
            return BadRequest(new { message = "This deliverable has already been approved by your Faculty Guide and is locked. Ask your guide to unlock it if a re-upload is needed." });
        }

        await using var stream = file.OpenReadStream();
        var stored = await _fileStorage.SaveFileAsync(collegeId, team.Id, $"phase-{phase.OrderIndex}", file.FileName, stream, ct);

        if (existing != null)
        {
            if (!string.IsNullOrWhiteSpace(existing.StorageKey))
            {
                try { await _fileStorage.DeleteFileAsync(existing.StorageKey, ct); } catch { }
            }
            existing.StorageKey = stored.StorageKey;
            existing.FileName = file.FileName;
            existing.ContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType;
            existing.FileSizeBytes = file.Length;
            existing.Status = PhaseSubmissionStatus.Submitted;
            existing.ReviewerRemarks = null;
            existing.SubmittedByUserId = studentId;
            existing.SubmittedAtUtc = DateTime.UtcNow;
        }
        else
        {
            existing = new TeamPhaseSubmission
            {
                CollegeId = collegeId,
                ProjectTeamId = team.Id,
                PhaseId = phase.Id,
                StorageKey = stored.StorageKey,
                FileName = file.FileName,
                ContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
                FileSizeBytes = file.Length,
                Status = PhaseSubmissionStatus.Submitted,
                SubmittedByUserId = studentId,
                SubmittedAtUtc = DateTime.UtcNow,
            };
            await _context.TeamPhaseSubmissions.AddAsync(existing, ct);
        }

        await _context.SaveChangesAsync(ct);

        if (team.GuideUserId.HasValue)
        {
            await _realtimeNotifier.NotifyUserAsync(collegeId, team.GuideUserId.Value, new TeamFormationRealtimeEvent
            {
                EventType = "PhaseDeliverableSubmitted",
                TeamId = team.Id,
                Status = PhaseSubmissionStatus.Submitted.ToString(),
            }, ct);
        }

        var submitterName = await _context.Users.Where(u => u.Id == studentId).Select(u => u.FullName).FirstOrDefaultAsync(ct) ?? "Student";
        return Ok(new TeamPhaseSubmissionDto
        {
            Id = existing.Id,
            PhaseId = existing.PhaseId,
            FileName = existing.FileName,
            FileSizeBytes = existing.FileSizeBytes,
            Links = ParseLinks(existing),
            Status = existing.Status.ToString(),
            ReviewerRemarks = existing.ReviewerRemarks,
            SubmittedByName = submitterName,
            SubmittedAtUtc = existing.SubmittedAtUtc,
        });
    }

    [HttpPost("student/phases/{phaseId:guid}/submit-links")]
    [Authorize(Policy = ProjectHubPolicies.StudentOrLead)]
    public async Task<ActionResult<TeamPhaseSubmissionDto>> SubmitPhaseLinks(
        Guid phaseId,
        [FromBody] SubmitPhaseLinksRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var studentId = _tenantContext.UserId!.Value;

        var cleanLinks = (request?.Links ?? new List<SubmittedLinkItemDto>())
            .Where(l => !string.IsNullOrWhiteSpace(l.Url))
            .Select(l => new SubmittedLinkItemDto
            {
                Id = l.Id?.Trim() ?? string.Empty,
                Title = l.Title?.Trim() ?? "Link",
                Url = l.Url.Trim(),
            })
            .ToList();

        if (cleanLinks.Count == 0)
            return BadRequest(new { message = "Please provide at least one valid URL." });

        foreach (var l in cleanLinks)
        {
            if (!Uri.TryCreate(l.Url, UriKind.Absolute, out var uri) ||
                (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            {
                return BadRequest(new { message = $"Invalid URL for '{l.Title}'. Must start with http:// or https://." });
            }
        }

        var team = await _context.TeamMembers
            .Include(m => m.ProjectTeam)
            .Where(m => m.UserId == studentId && m.IsActive && !m.IsDeleted &&
                        m.ProjectTeam != null && !m.ProjectTeam.IsDeleted &&
                        m.ProjectTeam.Status != ProjectStatus.Archived)
            .Select(m => m.ProjectTeam!)
            .FirstOrDefaultAsync(ct);

        if (team == null)
            return BadRequest(new { message = "You must belong to an active project team." });

        var phase = await _context.TrackEvaluationPhases
            .FirstOrDefaultAsync(p => p.Id == phaseId && p.CollegeId == collegeId && p.AcademicTrackId == team.AcademicTrackId && !p.IsDeleted, ct);
        if (phase == null)
            return NotFound(new { message = "Evaluation phase not found for your track." });

        if (!phase.RequiresDeliverable)
            return BadRequest(new { message = $"Stage '{phase.Name}' does not require deliverables." });

        if (phase.StartDateUtc.HasValue && DateTime.UtcNow < phase.StartDateUtc.Value)
            return BadRequest(new { message = $"Deliverable submission for '{phase.Name}' has not opened yet (opens {phase.StartDateUtc.Value:dd MMM yyyy})." });

        if (phase.DueDateUtc.HasValue && DateTime.UtcNow > phase.DueDateUtc.Value)
            return BadRequest(new { message = $"Deliverable deadline for '{phase.Name}' has passed ({phase.DueDateUtc.Value:dd MMM yyyy})." });

        var existing = await _context.TeamPhaseSubmissions
            .FirstOrDefaultAsync(s => s.CollegeId == collegeId && s.ProjectTeamId == team.Id && s.PhaseId == phase.Id && !s.IsDeleted, ct);

        if (existing != null && existing.Status == PhaseSubmissionStatus.Approved)
            return BadRequest(new { message = "This deliverable has already been approved by your Faculty Guide and is locked." });

        var serializedLinks = System.Text.Json.JsonSerializer.Serialize(cleanLinks);

        if (existing != null)
        {
            existing.LinksJson = serializedLinks;
            existing.Status = PhaseSubmissionStatus.Submitted;
            existing.ReviewerRemarks = null;
            existing.SubmittedByUserId = studentId;
            existing.SubmittedAtUtc = DateTime.UtcNow;
        }
        else
        {
            existing = new TeamPhaseSubmission
            {
                CollegeId = collegeId,
                ProjectTeamId = team.Id,
                PhaseId = phase.Id,
                LinksJson = serializedLinks,
                Status = PhaseSubmissionStatus.Submitted,
                SubmittedByUserId = studentId,
                SubmittedAtUtc = DateTime.UtcNow,
            };
            await _context.TeamPhaseSubmissions.AddAsync(existing, ct);
        }

        await _context.SaveChangesAsync(ct);

        if (team.GuideUserId.HasValue)
        {
            await _realtimeNotifier.NotifyUserAsync(collegeId, team.GuideUserId.Value, new TeamFormationRealtimeEvent
            {
                EventType = "PhaseDeliverableSubmitted",
                TeamId = team.Id,
                Status = PhaseSubmissionStatus.Submitted.ToString(),
            }, ct);
        }

        var submitterName = await _context.Users.Where(u => u.Id == studentId).Select(u => u.FullName).FirstOrDefaultAsync(ct) ?? "Student";
        return Ok(new TeamPhaseSubmissionDto
        {
            Id = existing.Id,
            PhaseId = existing.PhaseId,
            FileName = existing.FileName,
            FileSizeBytes = existing.FileSizeBytes,
            Links = cleanLinks,
            Status = existing.Status.ToString(),
            ReviewerRemarks = existing.ReviewerRemarks,
            SubmittedByName = submitterName,
            SubmittedAtUtc = existing.SubmittedAtUtc,
        });
    }

    // -------------------------------------------------------------------------
    // 3. Faculty Guide & Viva Evaluator Phase Review & Scoring
    // -------------------------------------------------------------------------

    [HttpGet("teams/{teamId:guid}/phases")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<ActionResult<List<TeamPhaseStatusDto>>> GetTeamPhases(Guid teamId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        var phases = await EnsureDefaultPhasesAsync(collegeId, team.AcademicTrackId, ct);
        return Ok(await BuildTeamPhaseStatusesAsync(collegeId, team, phases, callerId, isStudentCaller: false, includeScores: true, ct));
    }

    [HttpPost("submissions/{submissionId:guid}/review")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> ReviewPhaseSubmission(
        Guid submissionId,
        [FromBody] ReviewPhaseSubmissionRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var sub = await _context.TeamPhaseSubmissions
            .Include(s => s.ProjectTeam)
            .FirstOrDefaultAsync(s => s.Id == submissionId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (sub == null) return NotFound(new { message = "Submission not found." });

        var isGuide = sub.ProjectTeam?.GuideUserId == callerId;
        var isHodOrAdmin = _tenantContext.Role == UserRole.HOD || _tenantContext.IsSuperAdmin || _tenantContext.Role == UserRole.CollegeAdmin;
        if (!isGuide && !isHodOrAdmin)
            return Forbid();

        if (!request.Approve && string.IsNullOrWhiteSpace(request.Remarks))
            return BadRequest(new { message = "Please provide revision remarks when returning a submission." });

        sub.Status = request.Approve ? PhaseSubmissionStatus.Approved : PhaseSubmissionStatus.RevisionRequested;
        sub.ReviewerRemarks = request.Remarks?.Trim();
        sub.ReviewedByUserId = callerId;
        sub.ReviewedAtUtc = DateTime.UtcNow;

        if (!request.Approve && !string.IsNullOrWhiteSpace(sub.StorageKey))
        {
            try { await _fileStorage.DeleteFileAsync(sub.StorageKey, ct); } catch { }
            sub.StorageKey = string.Empty;
            sub.FileName = string.Empty;
            sub.FileSizeBytes = 0;
        }

        await _context.SaveChangesAsync(ct);
        return Ok(new
        {
            message = request.Approve
                ? "Deliverable approved and locked."
                : "Deliverable rejected with feedback; rejected file removed so the team can re-upload.",
            status = sub.Status.ToString()
        });
    }

    [HttpPost("submissions/{submissionId:guid}/unlock")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> UnlockPhaseSubmission(
        Guid submissionId,
        [FromBody] UnlockPhaseSubmissionRequest? request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var sub = await _context.TeamPhaseSubmissions
            .Include(s => s.ProjectTeam)
            .FirstOrDefaultAsync(s => s.Id == submissionId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (sub == null) return NotFound(new { message = "Submission not found." });

        var isGuide = sub.ProjectTeam?.GuideUserId == callerId;
        var isHodOrAdmin = _tenantContext.Role == UserRole.HOD || _tenantContext.IsSuperAdmin || _tenantContext.Role == UserRole.CollegeAdmin;
        if (!isGuide && !isHodOrAdmin)
            return Forbid();

        if (sub.Status != PhaseSubmissionStatus.Approved)
            return BadRequest(new { message = "Only approved submissions can be unlocked." });

        sub.Status = PhaseSubmissionStatus.RevisionRequested;
        sub.ReviewerRemarks = string.IsNullOrWhiteSpace(request?.Remarks)
            ? "Unlocked by Faculty Guide for re-upload."
            : request.Remarks.Trim();
        sub.ReviewedByUserId = callerId;
        sub.ReviewedAtUtc = DateTime.UtcNow;

        await _context.SaveChangesAsync(ct);
        return Ok(new { message = "Submission unlocked. Team can now re-upload.", status = sub.Status.ToString() });
    }

    [HttpPost("teams/{teamId:guid}/phases/{phaseId:guid}/score")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> SubmitPhaseScores(
        Guid teamId,
        Guid phaseId,
        [FromBody] SubmitPhaseScoresRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        var phase = await _context.TrackEvaluationPhases
            .Include(p => p.Criteria)
            .FirstOrDefaultAsync(p => p.Id == phaseId && p.CollegeId == collegeId && p.AcademicTrackId == team.AcademicTrackId && !p.IsDeleted, ct);
        if (phase == null) return NotFound(new { message = "Evaluation phase not found." });

        if (!phase.RequiresDeliverable)
        {
            return BadRequest(new { message = $"Stage '{phase.Name}' does not require deliverables." });
        }

        if (phase.StartDateUtc.HasValue && DateTime.UtcNow < phase.StartDateUtc.Value)
        {
            return BadRequest(new { message = $"Evaluation for '{phase.Name}' has not started yet (opens {phase.StartDateUtc.Value:dd MMM yyyy})." });
        }

        var canScore = await CanCallerScorePhaseAsync(collegeId, team, phase, callerId, ct);
        if (!canScore)
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "You are not authorized to score this phase (or you are the team's guide on a Viva Panel phase)." });

        var existingScores = await _context.TeamPhaseScores
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == teamId && s.PhaseId == phaseId && !s.IsDeleted)
            .ToListAsync(ct);

        if (existingScores.Any(s => s.IsLocked))
            return Conflict(new { message = "Scores for this phase are already locked." });

        if (request.LockScores && phase.RequiresDeliverable)
        {
            var hasSubmission = await _context.TeamPhaseSubmissions
                .AnyAsync(s => s.CollegeId == collegeId && s.ProjectTeamId == teamId && s.PhaseId == phaseId && !s.IsDeleted, ct);
            if (!hasSubmission && string.IsNullOrWhiteSpace(request.Remarks))
            {
                return BadRequest(new { message = "Deliverable must be uploaded before locking marks for this phase (or provide an exception remark)." });
            }
        }

        var criteriaById = phase.Criteria.Where(c => !c.IsDeleted).ToDictionary(c => c.Id);
        foreach (var entry in request.Scores)
        {
            if (!criteriaById.TryGetValue(entry.CriterionId, out var crit))
                return BadRequest(new { message = "Invalid criterion ID." });
            if (entry.Score < 0 || entry.Score > crit.MaxMarks)
                return BadRequest(new { message = $"Score for '{crit.Title}' must be between 0 and {crit.MaxMarks}." });

            var targetStudentId = crit.ScoringType == CriterionScoringType.Individual ? entry.StudentUserId : null;
            var existing = existingScores.FirstOrDefault(s => s.CriterionId == crit.Id && s.StudentUserId == targetStudentId);
            if (existing != null)
            {
                existing.Score = entry.Score;
                existing.Remarks = request.Remarks?.Trim();
                existing.EvaluatorUserId = callerId;
                existing.IsLocked = request.LockScores;
                existing.SubmittedAtUtc = DateTime.UtcNow;
            }
            else
            {
                await _context.TeamPhaseScores.AddAsync(new TeamPhaseScore
                {
                    CollegeId = collegeId,
                    ProjectTeamId = teamId,
                    PhaseId = phaseId,
                    CriterionId = crit.Id,
                    StudentUserId = targetStudentId,
                    EvaluatorUserId = callerId,
                    Score = entry.Score,
                    Remarks = request.Remarks?.Trim(),
                    IsLocked = request.LockScores,
                    SubmittedAtUtc = DateTime.UtcNow,
                }, ct);
            }
        }

        await _context.SaveChangesAsync(ct);
        return Ok(new { message = request.LockScores ? "Phase marks submitted and locked." : "Draft marks saved." });
    }

    [HttpGet("submissions/{submissionId:guid}/download")]
    [Authorize]
    public async Task<IActionResult> DownloadPhaseSubmission(Guid submissionId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var sub = await _context.TeamPhaseSubmissions
            .FirstOrDefaultAsync(s => s.Id == submissionId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (sub == null) return NotFound();

        var (stream, contentType) = await _fileStorage.OpenReadAsync(sub.StorageKey, ct);
        return File(stream, string.IsNullOrWhiteSpace(contentType) ? sub.ContentType : contentType, sub.FileName);
    }

    // -------------------------------------------------------------------------
    // 4. Coordinator Batch Progress & HOD Dynamic Results
    // -------------------------------------------------------------------------

    [HttpGet("tracks/{trackId:guid}/batch-progress")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<ActionResult<List<BatchTeamProgressDto>>> GetBatchProgress(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var phases = await EnsureDefaultPhasesAsync(collegeId, trackId, ct);
        var requiredPhaseIds = phases.Where(p => p.RequiresDeliverable).Select(p => p.Id).ToHashSet();

        var teams = await _context.ProjectTeams
            .Include(t => t.GuideUser)
            .Include(t => t.Members.Where(m => m.IsActive && !m.IsDeleted))
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted)
            .OrderBy(t => t.TeamCode)
            .ToListAsync(ct);

        var teamIds = teams.Select(t => t.Id).ToList();
        var verifiedLogCounts = await _context.WeeklyLogbooks
            .Where(l => l.CollegeId == collegeId && teamIds.Contains(l.ProjectTeamId) && l.IsVerified && !l.IsDeleted)
            .GroupBy(l => l.ProjectTeamId)
            .Select(g => new { TeamId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TeamId, x => x.Count, ct);

        var approvedSubCounts = await _context.TeamPhaseSubmissions
            .Where(s => s.CollegeId == collegeId && teamIds.Contains(s.ProjectTeamId) && requiredPhaseIds.Contains(s.PhaseId) && s.Status == PhaseSubmissionStatus.Approved && !s.IsDeleted)
            .GroupBy(s => s.ProjectTeamId)
            .Select(g => new { TeamId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TeamId, x => x.Count, ct);

        var lockedPhaseCounts = await _context.TeamPhaseScores
            .Where(s => s.CollegeId == collegeId && teamIds.Contains(s.ProjectTeamId) && s.IsLocked && !s.IsDeleted)
            .Select(s => new { s.ProjectTeamId, s.PhaseId })
            .Distinct()
            .GroupBy(x => x.ProjectTeamId)
            .Select(g => new { TeamId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TeamId, x => x.Count, ct);

        return Ok(teams.Select(t => new BatchTeamProgressDto
        {
            TeamId = t.Id,
            TeamCode = t.TeamCode,
            Title = t.Title,
            Status = t.Status.ToString(),
            GuideName = t.GuideUser?.FullName,
            MemberCount = t.Members.Count,
            VerifiedLogsCount = verifiedLogCounts.GetValueOrDefault(t.Id, 0),
            ApprovedSubmissionsCount = approvedSubCounts.GetValueOrDefault(t.Id, 0),
            RequiredSubmissionsCount = requiredPhaseIds.Count,
            CompletedEvaluationsCount = lockedPhaseCounts.GetValueOrDefault(t.Id, 0),
            TotalPhasesCount = phases.Count,
        }).ToList());
    }

    [HttpGet("tracks/{trackId:guid}/results")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<DynamicTrackResultsDto>> GetDynamicTrackResults(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var track = await _context.AcademicTracks
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Track not found." });

        var phases = await EnsureDefaultPhasesAsync(collegeId, trackId, ct);
        var plan = MapPlanDto(track, phases);

        var teams = await _context.ProjectTeams
            .AsNoTracking()
            .Include(t => t.Members.Where(m => m.IsActive && !m.IsDeleted))
                .ThenInclude(m => m.User)
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted &&
                        (t.Status == ProjectStatus.ActiveBuild ||
                         t.Status == ProjectStatus.AtRisk ||
                         t.Status == ProjectStatus.ReadyForViva ||
                         t.Status == ProjectStatus.Completed ||
                         t.Status == ProjectStatus.Archived))
            .OrderBy(t => t.TeamCode)
            .ToListAsync(ct);

        var teamIds = teams.Select(t => t.Id).ToList();
        var allScores = await _context.TeamPhaseScores
            .AsNoTracking()
            .Where(s => s.CollegeId == collegeId && teamIds.Contains(s.ProjectTeamId) && !s.IsDeleted)
            .ToListAsync(ct);

        var maxTotal = plan.TotalMarks;
        var rows = new List<StudentPhaseResultRowDto>();
        int pendingTeamsCount = 0;

        foreach (var team in teams)
        {
            var teamScores = allScores.Where(s => s.ProjectTeamId == team.Id).ToList();
            var isTeamEvaluationComplete = phases.Count > 0 && phases.All(ph =>
                teamScores.Any(s => s.PhaseId == ph.Id && s.IsLocked));
            if (!isTeamEvaluationComplete) pendingTeamsCount++;

            foreach (var member in team.Members)
            {
                if (member.User == null) continue;
                var phaseTotals = new Dictionary<Guid, decimal>();
                decimal grandTotal = 0;

                foreach (var phase in phases)
                {
                    var pScores = teamScores.Where(s => s.PhaseId == phase.Id).ToList();
                    decimal phaseSum = 0;
                    foreach (var crit in phase.Criteria.Where(c => !c.IsDeleted))
                    {
                        var match = crit.ScoringType == CriterionScoringType.Individual
                            ? pScores.FirstOrDefault(s => s.CriterionId == crit.Id && s.StudentUserId == member.UserId)
                            : pScores.FirstOrDefault(s => s.CriterionId == crit.Id && s.StudentUserId == null);
                        if (match != null) phaseSum += match.Score;
                    }
                    phaseTotals[phase.Id] = phaseSum;
                    grandTotal += phaseSum;
                }

                var pct = maxTotal > 0 ? (grandTotal / maxTotal) * 100m : 0m;
                rows.Add(new StudentPhaseResultRowDto
                {
                    TeamId = team.Id,
                    TeamCode = team.TeamCode,
                    ProjectTitle = team.Title,
                    StudentUserId = member.UserId,
                    StudentName = member.User.FullName,
                    EnrollmentCode = member.User.EnrollmentOrEmployeeCode,
                    PhaseScores = phaseTotals,
                    TotalScore = grandTotal,
                    MaxTotalScore = maxTotal,
                    Grade = isTeamEvaluationComplete ? ComputeLetterGrade(pct) : "Pending",
                    IsPassed = isTeamEvaluationComplete && pct >= 40m,
                    IsEvaluationComplete = isTeamEvaluationComplete,
                });
            }
        }

        return Ok(new DynamicTrackResultsDto
        {
            AcademicTrackId = track.Id,
            TrackName = track.Name,
            ResultsPublished = track.ResultsPublished,
            ResultsPublishedAtUtc = track.ResultsPublishedAtUtc,
            PendingTeamsCount = pendingTeamsCount,
            Phases = plan.Phases,
            Rows = rows,
        });
    }

    [HttpPost("tracks/{trackId:guid}/publish-results")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<IActionResult> PublishTrackResults(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Track not found." });

        var phases = await EnsureDefaultPhasesAsync(collegeId, trackId, ct);
        var activeTeams = await _context.ProjectTeams
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted &&
                        (t.Status == ProjectStatus.ActiveBuild ||
                         t.Status == ProjectStatus.AtRisk ||
                         t.Status == ProjectStatus.ReadyForViva ||
                         t.Status == ProjectStatus.Completed ||
                         t.Status == ProjectStatus.Archived))
            .Select(t => t.Id)
            .ToListAsync(ct);

        if (activeTeams.Count == 0)
            return BadRequest(new { message = "Cannot publish results: no active project teams found in this track." });

        var lockedScores = await _context.TeamPhaseScores
            .Where(s => s.CollegeId == collegeId && activeTeams.Contains(s.ProjectTeamId) && s.IsLocked && !s.IsDeleted)
            .Select(s => new { s.ProjectTeamId, s.PhaseId })
            .Distinct()
            .ToListAsync(ct);

        var incompleteCount = activeTeams.Count(tid =>
            phases.Any(ph => !lockedScores.Any(ls => ls.ProjectTeamId == tid && ls.PhaseId == ph.Id)));

        if (incompleteCount > 0)
            return BadRequest(new { message = $"Cannot publish results: {incompleteCount} team(s) still have pending or unlocked phase evaluations." });

        track.ResultsPublished = true;
        track.ResultsPublishedAtUtc = DateTime.UtcNow;
        await _context.SaveChangesAsync(ct);

        return Ok(new { message = "Track results published to students.", resultsPublishedAtUtc = track.ResultsPublishedAtUtc });
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private async Task<List<TrackEvaluationPhase>> EnsureDefaultPhasesAsync(Guid collegeId, Guid trackId, CancellationToken ct)
    {
        var existing = await _context.TrackEvaluationPhases
            .Include(p => p.Criteria.Where(c => !c.IsDeleted))
            .Where(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId && !p.IsDeleted)
            .OrderBy(p => p.OrderIndex)
            .ToListAsync(ct);

        if (existing.Count > 0) return existing;

        // Do not auto-seed default phases; HOD/Coordinator explicitly creates the evaluation plan.
        return existing;
    }

    private async Task<List<TrackEvaluationPhase>> UnusedDefaultPhasesSeedAsync1(Guid collegeId, Guid trackId, CancellationToken ct)
    {

        // Do not auto-seed default phases; HOD/Coordinator explicitly creates the evaluation plan.
        return new List<TrackEvaluationPhase>();
    }

    private async Task<List<TrackEvaluationPhase>> UnusedDefaultPhasesSeedAsync2(Guid collegeId, Guid trackId, CancellationToken ct)
    {

        var p1 = new TrackEvaluationPhase
        {
            CollegeId = collegeId,
            AcademicTrackId = trackId,
            OrderIndex = 1,
            Name = "Project Proposal & Planning",
            EvaluatorType = PhaseEvaluatorType.FacultyGuide,
            RequiresDeliverable = true,
            DeliverableLabel = "Project Proposal",
            AllowedFileTypes = "pdf",
            Criteria = new List<TrackEvaluationCriterion>
            {
                new() { CollegeId = collegeId, OrderIndex = 1, Title = "Problem definition and relevance", MaxMarks = 3, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 2, Title = "Proposed solution and feasibility", MaxMarks = 3, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 3, Title = "Understanding of problem and objectives", MaxMarks = 2, ScoringType = CriterionScoringType.Individual },
                new() { CollegeId = collegeId, OrderIndex = 4, Title = "Individual responsibilities and planned contribution", MaxMarks = 2, ScoringType = CriterionScoringType.Individual },
            },
        };

        var p2 = new TrackEvaluationPhase
        {
            CollegeId = collegeId,
            AcademicTrackId = trackId,
            OrderIndex = 2,
            Name = "Design & Mid-Semester Review",
            EvaluatorType = PhaseEvaluatorType.VivaPanel,
            RequiresDeliverable = true,
            DeliverableLabel = "Design and Progress Report",
            AllowedFileTypes = "pdf",
            Criteria = new List<TrackEvaluationCriterion>
            {
                new() { CollegeId = collegeId, OrderIndex = 1, Title = "System architecture and design quality", MaxMarks = 6, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 2, Title = "Requirements analysis and design decisions", MaxMarks = 4, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 3, Title = "Technical progress and initial implementation", MaxMarks = 4, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 4, Title = "Individual understanding of architecture and design", MaxMarks = 5, ScoringType = CriterionScoringType.Individual },
                new() { CollegeId = collegeId, OrderIndex = 5, Title = "Individual contribution demonstrated so far", MaxMarks = 3, ScoringType = CriterionScoringType.Individual },
                new() { CollegeId = collegeId, OrderIndex = 6, Title = "Response to technical questions", MaxMarks = 3, ScoringType = CriterionScoringType.Individual },
            },
        };

        var p3 = new TrackEvaluationPhase
        {
            CollegeId = collegeId,
            AcademicTrackId = trackId,
            OrderIndex = 3,
            Name = "Implementation & Testing Review",
            EvaluatorType = PhaseEvaluatorType.FacultyGuide,
            RequiresDeliverable = true,
            DeliverableLabel = "Implementation and Testing Report",
            AllowedFileTypes = "pdf",
            Criteria = new List<TrackEvaluationCriterion>
            {
                new() { CollegeId = collegeId, OrderIndex = 1, Title = "Implementation completeness and integration", MaxMarks = 8, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 2, Title = "Testing and functional correctness", MaxMarks = 5, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 3, Title = "Code/design quality and maintainability", MaxMarks = 2, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 4, Title = "Individual module implementation", MaxMarks = 6, ScoringType = CriterionScoringType.Individual },
                new() { CollegeId = collegeId, OrderIndex = 5, Title = "Individual debugging and problem-solving ability", MaxMarks = 4, ScoringType = CriterionScoringType.Individual },
            },
        };

        var p4 = new TrackEvaluationPhase
        {
            CollegeId = collegeId,
            AcademicTrackId = trackId,
            OrderIndex = 4,
            Name = "Final Demonstration & Viva",
            EvaluatorType = PhaseEvaluatorType.VivaPanel,
            RequiresDeliverable = true,
            DeliverableLabel = "Final Project Report",
            AllowedFileTypes = "pdf",
            Criteria = new List<TrackEvaluationCriterion>
            {
                new() { CollegeId = collegeId, OrderIndex = 1, Title = "Final functionality and completeness", MaxMarks = 8, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 2, Title = "Demonstration and working solution", MaxMarks = 4, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 3, Title = "Documentation quality", MaxMarks = 3, ScoringType = CriterionScoringType.Team },
                new() { CollegeId = collegeId, OrderIndex = 4, Title = "Individual technical viva", MaxMarks = 12, ScoringType = CriterionScoringType.Individual },
                new() { CollegeId = collegeId, OrderIndex = 5, Title = "Individual understanding of implemented modules", MaxMarks = 8, ScoringType = CriterionScoringType.Individual },
                new() { CollegeId = collegeId, OrderIndex = 6, Title = "Individual ability to explain limitations and future improvements", MaxMarks = 5, ScoringType = CriterionScoringType.Individual },
            },
        };

        var seeded = new List<TrackEvaluationPhase> { p1, p2, p3, p4 };
        await _context.TrackEvaluationPhases.AddRangeAsync(seeded, ct);
        await _context.SaveChangesAsync(ct);
        return seeded;
    }

    private static List<SubmittedLinkItemDto> ParseLinks(TeamPhaseSubmission sub)
    {
        if (!string.IsNullOrWhiteSpace(sub.LinksJson))
        {
            try
            {
                var parsed = System.Text.Json.JsonSerializer.Deserialize<List<SubmittedLinkItemDto>>(sub.LinksJson);
                if (parsed != null) return parsed;
            }
            catch
            {
                // Ignore malformed JSON
            }
        }
        return new List<SubmittedLinkItemDto>();
    }

    private static List<StageDeliverableItemDto> ParseDeliverables(TrackEvaluationPhase phase)
    {
        if (!string.IsNullOrWhiteSpace(phase.DeliverablesJson))
        {
            try
            {
                var parsed = System.Text.Json.JsonSerializer.Deserialize<List<StageDeliverableItemDto>>(phase.DeliverablesJson);
                if (parsed != null && parsed.Count > 0) return parsed;
            }
            catch
            {
                // fallback to legacy fields below
            }
        }

        if (phase.RequiresDeliverable)
        {
            return new List<StageDeliverableItemDto>
            {
                new()
                {
                    Id = $"legacy-{phase.Id:N}",
                    Title = string.IsNullOrWhiteSpace(phase.DeliverableLabel) ? $"{phase.Name} Deliverable" : phase.DeliverableLabel,
                    Kind = "File",
                    AllowedFormats = string.IsNullOrWhiteSpace(phase.AllowedFileTypes) ? "pdf" : phase.AllowedFileTypes,
                    IsRequired = true,
                }
            };
        }

        return new List<StageDeliverableItemDto>();
    }

    private static TrackEvaluationPlanDto MapPlanDto(AcademicTrack track, List<TrackEvaluationPhase> phases)
    {
        var phaseDtos = phases.OrderBy(p => p.OrderIndex).Select(p =>
        {
            var criteria = p.Criteria.Where(c => !c.IsDeleted).OrderBy(c => c.OrderIndex).Select(c => new EvaluationCriterionDto
            {
                Id = c.Id,
                OrderIndex = c.OrderIndex,
                Title = c.Title,
                MaxMarks = c.MaxMarks,
                ScoringType = c.ScoringType.ToString(),
            }).ToList();

            return new EvaluationPhaseDto
            {
                Id = p.Id,
                OrderIndex = p.OrderIndex,
                Name = p.Name,
                EvaluatorType = p.EvaluatorType.ToString(),
                IsGraded = p.IsGraded,
                RequiresDeliverable = p.RequiresDeliverable,
                DeliverableLabel = p.DeliverableLabel,
                AllowedFileTypes = p.AllowedFileTypes,
                Deliverables = ParseDeliverables(p),
                StartDateUtc = p.StartDateUtc,
                DueDateUtc = p.DueDateUtc,
                MaxMarks = criteria.Sum(c => c.MaxMarks),
                Criteria = criteria,
            };
        }).ToList();

        return new TrackEvaluationPlanDto
        {
            AcademicTrackId = track.Id,
            TrackName = track.Name,
            TotalMarks = phaseDtos.Sum(p => p.MaxMarks),
            ResultsPublished = track.ResultsPublished,
            ResultsPublishedAtUtc = track.ResultsPublishedAtUtc,
            Phases = phaseDtos,
        };
    }

    private async Task<List<TeamPhaseStatusDto>> BuildTeamPhaseStatusesAsync(
        Guid collegeId,
        ProjectTeam team,
        List<TrackEvaluationPhase> phases,
        Guid callerId,
        bool isStudentCaller,
        bool includeScores,
        CancellationToken ct)
    {
        var submissions = await _context.TeamPhaseSubmissions
            .Include(s => s.SubmittedByUser)
            .Include(s => s.ReviewedByUser)
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == team.Id && !s.IsDeleted)
            .ToListAsync(ct);

        var scores = includeScores
            ? await _context.TeamPhaseScores
                .Include(s => s.StudentUser)
                .Include(s => s.EvaluatorUser)
                .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == team.Id && !s.IsDeleted)
                .ToListAsync(ct)
            : new List<TeamPhaseScore>();

        var result = new List<TeamPhaseStatusDto>();
        foreach (var p in phases.OrderBy(x => x.OrderIndex))
        {
            var criteria = p.Criteria.Where(c => !c.IsDeleted).OrderBy(c => c.OrderIndex).Select(c => new EvaluationCriterionDto
            {
                Id = c.Id,
                OrderIndex = c.OrderIndex,
                Title = c.Title,
                MaxMarks = c.MaxMarks,
                ScoringType = c.ScoringType.ToString(),
            }).ToList();

            var sub = submissions.FirstOrDefault(s => s.PhaseId == p.Id);
            var phaseScores = scores.Where(s => s.PhaseId == p.Id).ToList();
            if (isStudentCaller)
            {
                phaseScores = phaseScores
                    .Where(s => s.StudentUserId == null || s.StudentUserId == callerId)
                    .ToList();
            }

            var canScore = !isStudentCaller && await CanCallerScorePhaseAsync(collegeId, team, p, callerId, ct);

            result.Add(new TeamPhaseStatusDto
            {
                PhaseId = p.Id,
                OrderIndex = p.OrderIndex,
                Name = p.Name,
                EvaluatorType = p.EvaluatorType.ToString(),
                IsGraded = p.IsGraded,
                RequiresDeliverable = p.RequiresDeliverable,
                DeliverableLabel = p.DeliverableLabel,
                AllowedFileTypes = p.AllowedFileTypes,
                Deliverables = ParseDeliverables(p),
                StartDateUtc = p.StartDateUtc,
                DueDateUtc = p.DueDateUtc,
                MaxMarks = criteria.Sum(c => c.MaxMarks),
                Criteria = criteria,
                Submission = sub == null ? null : new TeamPhaseSubmissionDto
                {
                    Id = sub.Id,
                    PhaseId = sub.PhaseId,
                    FileName = sub.FileName,
                    FileSizeBytes = sub.FileSizeBytes,
                    Links = ParseLinks(sub),
                    Status = sub.Status.ToString(),
                    ReviewerRemarks = sub.ReviewerRemarks,
                    SubmittedByName = sub.SubmittedByUser?.FullName ?? "Student",
                    SubmittedAtUtc = sub.SubmittedAtUtc,
                    ReviewedByName = sub.ReviewedByUser?.FullName,
                    ReviewedAtUtc = sub.ReviewedAtUtc,
                },
                Scores = phaseScores.Select(s => new TeamPhaseScoreDto
                {
                    CriterionId = s.CriterionId,
                    StudentUserId = s.StudentUserId,
                    StudentName = s.StudentUser?.FullName,
                    Score = s.Score,
                    Remarks = s.Remarks,
                    EvaluatorName = s.EvaluatorUser?.FullName ?? "Evaluator",
                    IsLocked = s.IsLocked,
                    SubmittedAtUtc = s.SubmittedAtUtc,
                }).ToList(),
                IsPhaseLocked = phaseScores.Any(s => s.IsLocked),
                CanCurrentUserScore = canScore,
                TotalAwarded = phaseScores.Sum(s => s.Score),
            });
        }

        return result;
    }

    private async Task<bool> CanCallerScorePhaseAsync(
        Guid collegeId,
        ProjectTeam team,
        TrackEvaluationPhase phase,
        Guid callerId,
        CancellationToken ct)
    {
        if (phase.EvaluatorType == PhaseEvaluatorType.FacultyGuide)
        {
            return team.GuideUserId == callerId;
        }

        // VivaPanel: evaluator must be on a VivaPanel for this department and CANNOT be the team's own guide
        if (team.GuideUserId == callerId) return false;

        return await _context.VivaPanelEvaluators
            .Include(e => e.VivaPanel)
            .AnyAsync(e => e.CollegeId == collegeId &&
                           e.EvaluatorUserId == callerId &&
                           !e.IsDeleted &&
                           e.VivaPanel != null &&
                           !e.VivaPanel.IsDeleted &&
                           e.VivaPanel.DepartmentId == team.DepartmentId, ct);
    }

    private static string ComputeLetterGrade(decimal pct) => pct switch
    {
        >= 90m => "O",
        >= 80m => "A+",
        >= 70m => "A",
        >= 60m => "B+",
        >= 50m => "B",
        >= 40m => "C",
        _ => "F"
    };
}

public record UnlockPhaseSubmissionRequest(string? Remarks);
