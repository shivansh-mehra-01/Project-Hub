using System.Text.Json;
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
using ProjectHub.Infrastructure.Services.Evaluation;

namespace ProjectHub.Api.Controllers;

[ApiController]
[Route("api/evaluation-workflow")]
[Authorize]
public class EvaluationWorkflowController : ControllerBase
{
    private readonly ProjectHubDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IFileStorageService _fileStorage;
    private readonly EvaluationAuthorizationService _auth;
    private readonly EvaluationPlanValidationService _validator;
    private readonly EvaluationDependencyAndMarkingService _engine;
    private readonly ITeamRealtimeNotifier _realtimeNotifier;

    public EvaluationWorkflowController(
        ProjectHubDbContext context,
        ITenantContext tenantContext,
        IFileStorageService fileStorage,
        EvaluationAuthorizationService auth,
        EvaluationPlanValidationService validator,
        EvaluationDependencyAndMarkingService engine,
        ITeamRealtimeNotifier realtimeNotifier)
    {
        _context = context;
        _tenantContext = tenantContext;
        _fileStorage = fileStorage;
        _auth = auth;
        _validator = validator;
        _engine = engine;
        _realtimeNotifier = realtimeNotifier;
    }

    // -------------------------------------------------------------------------
    // 1. Evaluation Plan Builder, Templates, Validation, Publishing & Amendments
    // -------------------------------------------------------------------------

    [HttpGet("tracks/{trackId:guid}/plan")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<ActionResult<EvaluationPlanDetailDto>> GetTrackPlan(
        Guid trackId,
        [FromQuery] string? template,
        [FromQuery] bool checkOnly = false,
        CancellationToken ct = default)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var track = await _context.AcademicTracks
            .Include(t => t.SemesterTerm)
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });

        var canAdmin = await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct);
        if (!canAdmin && _tenantContext.Role != UserRole.Faculty)
            return Forbid();

        var plan = await LoadPlanAsync(collegeId, track.Id, ct);
        if (plan == null)
        {
            if (checkOnly)
            {
                return Ok(new EvaluationPlanDetailDto
                {
                    Id = Guid.Empty,
                    AcademicTrackId = track.Id,
                    TrackName = track.Name,
                    AcademicYear = track.AcademicYear,
                    SemesterName = track.SemesterTerm?.SemesterName,
                    Status = "Uninitialized",
                    ResultsPublished = track.ResultsPublished
                });
            }

            if (!canAdmin)
                return NotFound(new { message = "Evaluation plan has not been created for this project window yet." });

            // Initialize an editable Draft plan from the requested template (default: engineering-default)
            var templateKey = string.Equals(template, "blank", StringComparison.OrdinalIgnoreCase)
                ? "blank"
                : "engineering-default";
            var seed = templateKey == "blank"
                ? EvaluationTemplateFactory.CreateBlankTemplate(track.Name)
                : EvaluationTemplateFactory.CreateEngineeringDefaultTemplate(track.Name);

            plan = await CreateInitialPlanAsync(collegeId, track, callerId, seed, ct);
        }

        return Ok(MapPlanDetail(plan, track));
    }

    [HttpPost("tracks/{trackId:guid}/apply-template")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<EvaluationPlanDetailDto>> ApplyTemplate(
        Guid trackId,
        [FromQuery] string templateKey,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var track = await _context.AcademicTracks
            .Include(t => t.SemesterTerm)
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });

        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var req = string.Equals(templateKey, "blank", StringComparison.OrdinalIgnoreCase)
            ? EvaluationTemplateFactory.CreateBlankTemplate(track.Name)
            : EvaluationTemplateFactory.CreateEngineeringDefaultTemplate(track.Name);

        return await SaveDraftPlan(trackId, req, ct);
    }

    [HttpPut("tracks/{trackId:guid}/plan")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<EvaluationPlanDetailDto>> SaveDraftPlan(
        Guid trackId,
        [FromBody] SaveEvaluationPlanRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var track = await _context.AcademicTracks
            .Include(t => t.SemesterTerm)
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });

        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        var plan = await LoadPlanAsync(collegeId, track.Id, ct);

        if (plan == null)
        {
            plan = await CreateInitialPlanAsync(collegeId, track, callerId, request, ct);
            return Ok(MapPlanDetail(plan, track));
        }

        // Find or create a Draft version; if active version is Published, require CreateAmendment first
        var draftVersion = plan.Versions
            .Where(v => !v.IsDeleted && v.Status == EvaluationPlanStatus.Draft)
            .OrderByDescending(v => v.VersionNumber)
            .FirstOrDefault();

        if (draftVersion == null)
        {
            return Conflict(new { message = "Published plans cannot be silently overwritten. Create a controlled amendment revision first." });
        }

        await ReplaceVersionContentsAsync(collegeId, draftVersion, request, ct);
        plan.Title = string.IsNullOrWhiteSpace(request.Title) ? plan.Title : request.Title.Trim();
        plan.Description = request.Description?.Trim();
        plan.TemplateKey = string.IsNullOrWhiteSpace(request.TemplateKey) ? plan.TemplateKey : request.TemplateKey.Trim();
        plan.DeclaredMaxMarks = request.DeclaredMaxMarks;
        plan.RoundingPolicy = string.IsNullOrWhiteSpace(request.RoundingPolicy) ? "TwoDecimals" : request.RoundingPolicy;
        plan.LastModifiedByUserId = callerId;
        plan.LastModifiedByRole = roleLabel;
        draftVersion.ChangeSummary = request.ChangeSummary?.Trim() ?? draftVersion.ChangeSummary;

        AddAuditLog(collegeId, track.DepartmentId, track.Id, plan.Id, draftVersion.VersionNumber,
            null, null, null, null, "PlanDraftUpdated", callerId, roleLabel, null,
            JsonSerializer.Serialize(new { plan.Title, plan.DeclaredMaxMarks, StageCount = request.Stages.Count }),
            request.ChangeSummary);

        await _context.SaveChangesAsync(ct);

        var reloaded = await LoadPlanAsync(collegeId, track.Id, ct);
        return Ok(MapPlanDetail(reloaded!, track));
    }

    [HttpPost("tracks/{trackId:guid}/validate")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<PlanValidationResultDto>> ValidatePlan(
        Guid trackId,
        [FromBody] SaveEvaluationPlanRequest? request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        SaveEvaluationPlanRequest target;
        if (request != null && request.Stages != null)
        {
            target = request;
        }
        else
        {
            var plan = await LoadPlanAsync(collegeId, track.Id, ct);
            if (plan == null) return NotFound(new { message = "Evaluation plan not found." });
            var active = GetActiveVersion(plan);
            target = MapVersionToSaveRequest(plan, active);
        }

        return Ok(_validator.Validate(target));
    }

    [HttpPost("tracks/{trackId:guid}/publish")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<EvaluationPlanDetailDto>> PublishPlan(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .Include(t => t.SemesterTerm)
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var plan = await LoadPlanAsync(collegeId, track.Id, ct);
        if (plan == null) return NotFound(new { message = "Evaluation plan not found." });

        var draft = plan.Versions
            .Where(v => !v.IsDeleted && v.Status == EvaluationPlanStatus.Draft)
            .OrderByDescending(v => v.VersionNumber)
            .FirstOrDefault();
        if (draft == null)
            return BadRequest(new { message = "No draft version available to publish." });

        var validation = _validator.Validate(MapVersionToSaveRequest(plan, draft));
        if (!validation.IsValid)
        {
            return BadRequest(new { message = "Plan validation failed before publication.", errors = validation.Errors });
        }

        // Archive previous published versions
        foreach (var prev in plan.Versions.Where(v => !v.IsDeleted && v.Status == EvaluationPlanStatus.Published && v.Id != draft.Id))
        {
            prev.Status = EvaluationPlanStatus.Archived;
        }

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        draft.Status = EvaluationPlanStatus.Published;
        draft.PublishedAtUtc = DateTime.UtcNow;
        draft.PublishedByUserId = callerId;
        draft.PublishedByRole = roleLabel;
        draft.SnapshotJson = JsonSerializer.Serialize(MapVersionDto(draft));

        plan.Status = EvaluationPlanStatus.Published;
        plan.PublishedVersionId = draft.Id;
        plan.CurrentVersionNumber = draft.VersionNumber;
        plan.LastModifiedByUserId = callerId;
        plan.LastModifiedByRole = roleLabel;

        AddAuditLog(collegeId, track.DepartmentId, track.Id, plan.Id, draft.VersionNumber,
            null, null, null, null, "PlanPublished", callerId, roleLabel, null,
            JsonSerializer.Serialize(new { draft.VersionNumber, StageCount = draft.Stages.Count }),
            "Published evaluation plan.");

        await _context.SaveChangesAsync(ct);

        // Recalculate progress for all active teams on this track
        var teamIds = await _context.ProjectTeams
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == track.Id && !t.IsDeleted)
            .Select(t => t.Id)
            .ToListAsync(ct);

        foreach (var tid in teamIds)
        {
            await _engine.RecalculateTeamProgressAsync(collegeId, tid, draft, plan.RoundingPolicy, ct);
        }
        await _context.SaveChangesAsync(ct);

        var reloaded = await LoadPlanAsync(collegeId, track.Id, ct);
        return Ok(MapPlanDetail(reloaded!, track));
    }

    [HttpGet("tracks/{trackId:guid}/amendment-impact")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<PlanAmendmentImpactDto>> GetAmendmentImpact(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var teamIds = await _context.ProjectTeams
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted)
            .Select(t => t.Id)
            .ToListAsync(ct);

        var subCount = teamIds.Count == 0 ? 0 : await _context.RequirementSubmissions
            .CountAsync(s => s.CollegeId == collegeId && teamIds.Contains(s.ProjectTeamId) && !s.IsDeleted, ct);

        var finalizedCount = teamIds.Count == 0 ? 0 : await _context.TeamStageEvaluationRecords
            .CountAsync(r => r.CollegeId == collegeId && teamIds.Contains(r.ProjectTeamId) &&
                             (r.MarksStatus == MarksStatus.Finalized || r.MarksStatus == MarksStatus.Published) && !r.IsDeleted, ct);

        return Ok(new PlanAmendmentImpactDto
        {
            AffectedTeamsCount = teamIds.Count,
            ExistingSubmissionsCount = subCount,
            FinalizedMarksCount = finalizedCount,
            Notes = new List<string>
            {
                "Creating an amendment opens a new Draft revision without modifying historical submissions or finalized marks.",
                "Existing teams remain on the currently published version until the new revision is validated and published."
            }
        });
    }

    [HttpPost("tracks/{trackId:guid}/amendments")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<EvaluationPlanDetailDto>> CreateAmendment(
        Guid trackId,
        [FromBody] CreatePlanAmendmentRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .Include(t => t.SemesterTerm)
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        if (!request.ConfirmImpact)
            return BadRequest(new { message = "Explicit confirmation of amendment impact is required." });

        var plan = await LoadPlanAsync(collegeId, track.Id, ct);
        if (plan == null) return NotFound(new { message = "Evaluation plan not found." });

        if (plan.Versions.Any(v => !v.IsDeleted && v.Status == EvaluationPlanStatus.Draft))
            return Conflict(new { message = "A draft revision already exists for this plan." });

        var published = plan.Versions
            .Where(v => !v.IsDeleted && v.Status == EvaluationPlanStatus.Published)
            .OrderByDescending(v => v.VersionNumber)
            .FirstOrDefault();
        if (published == null)
            return BadRequest(new { message = "No published version found to amend." });

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        var nextVersionNumber = plan.Versions.Max(v => v.VersionNumber) + 1;
        var cloneReq = MapVersionToSaveRequest(plan, published);
        cloneReq.ChangeSummary = string.IsNullOrWhiteSpace(request.ChangeSummary)
            ? $"Amendment v{nextVersionNumber}"
            : request.ChangeSummary.Trim();

        var newVersion = new EvaluationPlanVersion
        {
            CollegeId = collegeId,
            EvaluationPlanId = plan.Id,
            VersionNumber = nextVersionNumber,
            Status = EvaluationPlanStatus.Draft,
            ChangeSummary = cloneReq.ChangeSummary,
            CreatedByUserId = callerId,
            CreatedByRole = roleLabel
        };
        _context.EvaluationPlanVersions.Add(newVersion);
        await _context.SaveChangesAsync(ct);

        await ReplaceVersionContentsAsync(collegeId, newVersion, cloneReq, ct);
        plan.CurrentVersionNumber = nextVersionNumber;
        plan.LastModifiedByUserId = callerId;
        plan.LastModifiedByRole = roleLabel;

        AddAuditLog(collegeId, track.DepartmentId, track.Id, plan.Id, nextVersionNumber,
            null, null, null, null, "PlanAmendmentCreated", callerId, roleLabel,
            JsonSerializer.Serialize(new { PreviousVersion = published.VersionNumber }),
            JsonSerializer.Serialize(new { NewDraftVersion = nextVersionNumber }),
            cloneReq.ChangeSummary);

        await _context.SaveChangesAsync(ct);

        var reloaded = await LoadPlanAsync(collegeId, track.Id, ct);
        return Ok(MapPlanDetail(reloaded!, track));
    }

    // -------------------------------------------------------------------------
    // 2. Student & Team Evaluation Journey (Read + Recalculation)
    // -------------------------------------------------------------------------

    [HttpGet("student/journey")]
    [Authorize(Policy = ProjectHubPolicies.StudentOrLead)]
    public async Task<ActionResult<TeamEvaluationJourneyDto>> GetStudentJourney(CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var membership = await _context.TeamMembers
            .Include(m => m.ProjectTeam)
            .Where(m => m.CollegeId == collegeId && m.UserId == callerId && !m.IsDeleted)
            .OrderByDescending(m => m.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (membership?.ProjectTeam == null || membership.ProjectTeam.AcademicTrackId == Guid.Empty)
            return Ok(new TeamEvaluationJourneyDto());

        return await BuildJourneyResponseAsync(collegeId, membership.ProjectTeam, callerId, isStudentCaller: true, ct);
    }

    [HttpGet("teams/{teamId:guid}/journey")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<ActionResult<TeamEvaluationJourneyDto>> GetTeamJourney(Guid teamId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        if (!await _auth.CanViewTeamEvaluationAsync(collegeId, team, callerId, ct))
            return Forbid();

        return await BuildJourneyResponseAsync(collegeId, team, callerId, isStudentCaller: false, ct);
    }

    // -------------------------------------------------------------------------
    // 3. Flexible Artifact Selections (Student Select + Guide/Admin Review)
    // -------------------------------------------------------------------------

    [HttpPost("groups/{groupId:guid}/select-artifacts")]
    [Authorize(Policy = ProjectHubPolicies.StudentOrLead)]
    public async Task<IActionResult> SelectFlexibleArtifacts(
        Guid groupId,
        [FromBody] SelectArtifactsRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await GetStudentActiveTeamAsync(collegeId, callerId, ct);
        if (team == null) return BadRequest(new { message = "You are not assigned to an active project team." });

        var group = await _context.FlexibleRequirementGroups
            .Include(g => g.StageConfig)
            .FirstOrDefaultAsync(g => g.Id == groupId && g.CollegeId == collegeId && !g.IsDeleted, ct);
        if (group?.StageConfig == null) return NotFound(new { message = "Flexible requirement group not found." });

        var lockError = await VerifyStageUnlockedForTeamAsync(collegeId, team, group.StageConfig, ct);
        if (lockError != null) return lockError;

        var selections = request.Selections ?? new List<ArtifactSelectionInput>();
        if (selections.Count < group.MinRequiredSelections || selections.Count > group.MaxAllowedSelections)
        {
            return BadRequest(new { message = $"Please select between {group.MinRequiredSelections} and {group.MaxAllowedSelections} distinct artifacts." });
        }

        var distinctKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var existing = await _context.TeamArtifactSelections
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == team.Id && s.FlexibleGroupId == group.Id && !s.IsDeleted)
            .ToListAsync(ct);

        foreach (var ex in existing) ex.IsDeleted = true;

        foreach (var item in selections)
        {
            var key = item.ArtifactKey.Trim();
            if (string.IsNullOrWhiteSpace(key) || !distinctKeys.Add(key))
                return BadRequest(new { message = $"Duplicate or invalid artifact selection: '{item.ArtifactLabel}'." });

            if (item.IsCustom && !group.AllowCustomArtifacts)
                return BadRequest(new { message = "Custom artifacts are not permitted for this group." });

            _context.TeamArtifactSelections.Add(new TeamArtifactSelection
            {
                CollegeId = collegeId,
                ProjectTeamId = team.Id,
                FlexibleGroupId = group.Id,
                ArtifactKey = key,
                ArtifactLabel = string.IsNullOrWhiteSpace(item.ArtifactLabel) ? key : item.ArtifactLabel.Trim(),
                IsCustom = item.IsCustom,
                Justification = item.Justification?.Trim(),
                ApprovalStatus = group.RequireSelectionApproval
                    ? RequirementSubmissionStatus.Submitted
                    : RequirementSubmissionStatus.Approved
            });
        }

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, team, ct);
        return Ok(new { message = "Artifact selections saved." });
    }

    [HttpPost("artifact-selections/{selectionId:guid}/review")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> ReviewArtifactSelection(
        Guid selectionId,
        [FromBody] ReviewArtifactSelectionRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var selection = await _context.TeamArtifactSelections
            .Include(s => s.ProjectTeam)
            .Include(s => s.FlexibleGroup)
            .FirstOrDefaultAsync(s => s.Id == selectionId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (selection?.ProjectTeam == null || selection.FlexibleGroup == null)
            return NotFound(new { message = "Artifact selection not found." });

        if (!await _auth.CanReviewTeamRequirementAsync(collegeId, selection.ProjectTeam, selection.FlexibleGroup.ReviewerRole, callerId, ct))
            return Forbid();

        if (!string.Equals(request.Decision, "Approve", StringComparison.OrdinalIgnoreCase) &&
            string.IsNullOrWhiteSpace(request.Remarks))
        {
            return BadRequest(new { message = "Feedback remarks are required when requesting changes or rejecting." });
        }

        var prev = selection.ApprovalStatus.ToString();
        selection.ApprovalStatus = request.Decision.ToLowerInvariant() switch
        {
            "approve" => RequirementSubmissionStatus.Approved,
            "reject" => RequirementSubmissionStatus.Rejected,
            _ => RequirementSubmissionStatus.ChangesRequested
        };
        selection.ReviewedByUserId = callerId;
        selection.ReviewedAtUtc = DateTime.UtcNow;
        selection.ReviewerRemarks = request.Remarks?.Trim();

        var track = await _context.AcademicTracks.AsNoTracking().FirstOrDefaultAsync(t => t.Id == selection.ProjectTeam.AcademicTrackId, ct);
        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);

        AddAuditLog(collegeId, selection.ProjectTeam.DepartmentId, selection.ProjectTeam.AcademicTrackId,
            null, null, selection.ProjectTeamId, null, selection.FlexibleGroup.StageConfigId, null,
            "ArtifactSelectionReviewed", callerId, roleLabel, prev, selection.ApprovalStatus.ToString(), request.Remarks);

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, selection.ProjectTeam, ct);
        return Ok(new { message = $"Artifact selection {selection.ApprovalStatus}." });
    }

    // -------------------------------------------------------------------------
    // 4. Requirement Submissions (File / URL / Text / Existing Deliverable) & Review
    // -------------------------------------------------------------------------

    [HttpPost("requirements/{requirementId:guid}/submit")]
    [Authorize(Policy = ProjectHubPolicies.StudentOrLead)]
    public async Task<ActionResult<RequirementSubmissionDto>> SubmitRequirement(
        Guid requirementId,
        [FromForm] IFormFile? file,
        [FromForm] string? submissionKind,
        [FromForm] string? externalUrl,
        [FromForm] string? textContent,
        [FromForm] Guid? referencedDeliverableId,
        [FromForm] Guid? artifactSelectionId,
        [FromForm] string? notes,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await GetStudentActiveTeamAsync(collegeId, callerId, ct);
        if (team == null) return BadRequest(new { message = "You are not assigned to an active project team." });

        var req = await _context.EvaluationRequirements
            .Include(r => r.StageConfig)
            .FirstOrDefaultAsync(r => r.Id == requirementId && r.CollegeId == collegeId && !r.IsDeleted, ct);
        if (req?.StageConfig == null) return NotFound(new { message = "Requirement not found." });

        // Backend Stage-Lock Enforcement
        var lockError = await VerifyStageUnlockedForTeamAsync(collegeId, team, req.StageConfig, ct);
        if (lockError != null) return lockError;

        if (req.OpeningDateUtc.HasValue && DateTime.UtcNow < req.OpeningDateUtc.Value)
            return BadRequest(new { message = $"This requirement opens on {req.OpeningDateUtc.Value:MMM dd, yyyy}." });

        if (req.StageConfig.LateSubmissionPolicy == LateSubmissionPolicy.BlockAfterDeadline &&
            (req.DeadlineUtc ?? req.StageConfig.SubmissionDeadlineUtc) is DateTime dl &&
            DateTime.UtcNow > dl)
        {
            return BadRequest(new { message = "Submission deadline has passed and late submissions are blocked." });
        }

        var kind = string.IsNullOrWhiteSpace(submissionKind) ? "File" : submissionKind.Trim();
        string? storageKey = null;
        string? fileName = null;
        string? contentType = null;
        long? fileSize = null;

        if (string.Equals(kind, "File", StringComparison.OrdinalIgnoreCase))
        {
            if (!req.AllowFileSubmission) return BadRequest(new { message = "File submission is not enabled for this requirement." });
            if (file == null || file.Length == 0) return BadRequest(new { message = "Please attach a file." });
            if (file.Length > req.MaxFileSizeBytes)
                return BadRequest(new { message = $"File exceeds max allowed size ({req.MaxFileSizeBytes / (1024 * 1024)} MB)." });

            using var stream = file.OpenReadStream();
            var stored = await _fileStorage.SaveEvaluationFileAsync(collegeId, team.Id, file.FileName, stream, ct);
            storageKey = stored.StorageKey;
            fileName = stored.FileName;
            contentType = stored.ContentType;
            fileSize = stored.FileSizeBytes;
        }
        else if (string.Equals(kind, "Url", StringComparison.OrdinalIgnoreCase))
        {
            if (!req.AllowUrlSubmission) return BadRequest(new { message = "URL submission is not enabled for this requirement." });
            if (string.IsNullOrWhiteSpace(externalUrl) || !Uri.TryCreate(externalUrl.Trim(), UriKind.Absolute, out _))
                return BadRequest(new { message = "Please provide a valid absolute URL." });
        }
        else if (string.Equals(kind, "Text", StringComparison.OrdinalIgnoreCase))
        {
            if (!req.AllowTextSubmission) return BadRequest(new { message = "Text submission is not enabled for this requirement." });
            if (string.IsNullOrWhiteSpace(textContent))
                return BadRequest(new { message = "Please provide text response content." });
        }
        else if (string.Equals(kind, "ExistingDeliverable", StringComparison.OrdinalIgnoreCase))
        {
            if (!req.AllowExistingDeliverableRef || !referencedDeliverableId.HasValue)
                return BadRequest(new { message = "Valid existing deliverable reference is required." });
        }

        var submission = await _context.RequirementSubmissions
            .Include(s => s.Versions)
            .FirstOrDefaultAsync(s => s.CollegeId == collegeId &&
                                      s.ProjectTeamId == team.Id &&
                                      s.RequirementId == req.Id &&
                                      s.ArtifactSelectionId == artifactSelectionId &&
                                      !s.IsDeleted, ct);

        if (submission != null)
        {
            if (submission.Status == RequirementSubmissionStatus.Approved)
                return BadRequest(new { message = "This requirement is already approved." });
            if (!req.AllowResubmission && submission.Versions.Count > 0)
                return BadRequest(new { message = "Resubmission is not permitted for this requirement." });

            submission.CurrentVersionNumber += 1;
            submission.Status = RequirementSubmissionStatus.Submitted;
            submission.SubmittedByUserId = callerId;
            submission.SubmittedAtUtc = DateTime.UtcNow;
        }
        else
        {
            submission = new RequirementSubmission
            {
                CollegeId = collegeId,
                ProjectTeamId = team.Id,
                StageConfigId = req.StageConfigId,
                RequirementId = req.Id,
                ArtifactSelectionId = artifactSelectionId,
                CurrentVersionNumber = 1,
                Status = RequirementSubmissionStatus.Submitted,
                SubmittedByUserId = callerId,
                SubmittedAtUtc = DateTime.UtcNow
            };
            _context.RequirementSubmissions.Add(submission);
            await _context.SaveChangesAsync(ct);
        }

        var version = new RequirementSubmissionVersion
        {
            CollegeId = collegeId,
            RequirementSubmissionId = submission.Id,
            VersionNumber = submission.CurrentVersionNumber,
            SubmissionKind = kind,
            StorageKey = storageKey,
            FileName = fileName,
            ContentType = contentType,
            FileSizeBytes = fileSize,
            ExternalUrl = externalUrl?.Trim(),
            TextContent = textContent?.Trim(),
            ReferencedDeliverableId = referencedDeliverableId,
            SubmittedByUserId = callerId,
            SubmittedAtUtc = DateTime.UtcNow,
            Notes = notes?.Trim()
        };
        _context.RequirementSubmissionVersions.Add(version);

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, team, ct);

        var reloaded = await _context.RequirementSubmissions
            .Include(s => s.SubmittedByUser)
            .Include(s => s.ReviewedByUser)
            .Include(s => s.Versions).ThenInclude(v => v.SubmittedByUser)
            .FirstAsync(s => s.Id == submission.Id, ct);

        return Ok(MapSubmissionDto(reloaded));
    }

    [HttpPost("submissions/{submissionId:guid}/review")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> ReviewSubmission(
        Guid submissionId,
        [FromBody] ReviewRequirementSubmissionRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var submission = await _context.RequirementSubmissions
            .Include(s => s.ProjectTeam)
            .Include(s => s.Requirement)
            .Include(s => s.StageConfig)
            .FirstOrDefaultAsync(s => s.Id == submissionId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (submission?.ProjectTeam == null || submission.Requirement == null || submission.StageConfig == null)
            return NotFound(new { message = "Submission not found." });

        // Strict role guard: ManualMarks requirements can only be reviewed/scored by HOD, Coordinator, or Authorized Evaluator (never plain Guide).
        var effectiveReviewerRole = submission.Requirement.EvaluationMethod == RequirementEvaluationMethod.ManualMarks
                                    && submission.Requirement.ReviewerRole == EvaluationReviewerRole.FacultyGuide
            ? EvaluationReviewerRole.HodOrCoordinator
            : submission.Requirement.ReviewerRole;

        if (!await _auth.CanReviewTeamRequirementAsync(collegeId, submission.ProjectTeam, effectiveReviewerRole, callerId, ct))
            return Forbid();

        var decision = request.Decision.Trim().ToLowerInvariant();
        if (decision != "approve" && string.IsNullOrWhiteSpace(request.Remarks))
            return BadRequest(new { message = "Feedback remarks are required when requesting changes or rejecting." });

        var prevStatus = submission.Status.ToString();
        var prevMarks = submission.AwardedMarks;
        var approvalId = Guid.NewGuid();

        if (decision == "approve")
        {
            submission.Status = RequirementSubmissionStatus.Approved;
            // Idempotent auto-marking: only award once per approval, never duplicate
            if (submission.MarksAwardedByApprovalId == null)
            {
                if (submission.Requirement.EvaluationMethod == RequirementEvaluationMethod.FixedAfterApproval)
                {
                    var ov = await _context.TeamRequirementOverrides
                        .AsNoTracking()
                        .FirstOrDefaultAsync(o => o.CollegeId == collegeId && o.ProjectTeamId == submission.ProjectTeamId && o.RequirementId == submission.RequirementId && !o.IsDeleted, ct);
                    submission.AwardedMarks = ov?.CustomMaxMarks ?? submission.Requirement.MaxMarks;
                    submission.MarksAwardedAtUtc = DateTime.UtcNow;
                    submission.MarksAwardedByApprovalId = approvalId;
                }
                else if (submission.Requirement.EvaluationMethod == RequirementEvaluationMethod.ManualMarks)
                {
                    var ov = await _context.TeamRequirementOverrides
                        .AsNoTracking()
                        .FirstOrDefaultAsync(o => o.CollegeId == collegeId && o.ProjectTeamId == submission.ProjectTeamId && o.RequirementId == submission.RequirementId && !o.IsDeleted, ct);
                    var maxAllowed = ov?.CustomMaxMarks ?? submission.Requirement.MaxMarks;
                    var awarded = request.AwardedMarks ?? maxAllowed;
                    if (awarded < 0 || awarded > maxAllowed)
                        return BadRequest(new { message = $"Awarded marks ({awarded}) must be between 0 and {maxAllowed}." });
                    submission.AwardedMarks = awarded;
                    submission.MarksAwardedAtUtc = DateTime.UtcNow;
                    submission.MarksAwardedByApprovalId = approvalId;
                }
                else if (submission.Requirement.EvaluationMethod == RequirementEvaluationMethod.FlexibleGroup &&
                         submission.Requirement.FlexibleGroupId.HasValue)
                {
                    var grp = await _context.FlexibleRequirementGroups
                        .FirstOrDefaultAsync(g => g.Id == submission.Requirement.FlexibleGroupId.Value && !g.IsDeleted, ct);
                    submission.AwardedMarks = grp?.MarksPerArtifact ?? submission.Requirement.MaxMarks;
                    submission.MarksAwardedAtUtc = DateTime.UtcNow;
                    submission.MarksAwardedByApprovalId = approvalId;
                }
            }
        }
        else if (decision == "reject")
        {
            submission.Status = RequirementSubmissionStatus.Rejected;
            submission.AwardedMarks = 0m;
            submission.MarksAwardedAtUtc = null;
            submission.MarksAwardedByApprovalId = null;
        }
        else
        {
            submission.Status = RequirementSubmissionStatus.ChangesRequested;
            submission.AwardedMarks = 0m;
            submission.MarksAwardedAtUtc = null;
            submission.MarksAwardedByApprovalId = null;
        }

        var track = await _context.AcademicTracks.AsNoTracking().FirstOrDefaultAsync(t => t.Id == submission.ProjectTeam.AcademicTrackId, ct);
        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);

        submission.ReviewedByUserId = callerId;
        submission.ReviewedByRole = roleLabel;
        submission.ReviewedAtUtc = DateTime.UtcNow;
        submission.ReviewerRemarks = request.Remarks?.Trim();

        AddAuditLog(collegeId, submission.ProjectTeam.DepartmentId, submission.ProjectTeam.AcademicTrackId,
            null, null, submission.ProjectTeamId, null, submission.StageConfigId, submission.RequirementId,
            "SubmissionReviewed", callerId, roleLabel,
            JsonSerializer.Serialize(new { Status = prevStatus, AwardedMarks = prevMarks }),
            JsonSerializer.Serialize(new { Status = submission.Status.ToString(), submission.AwardedMarks }),
            request.Remarks);

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, submission.ProjectTeam, ct);

        return Ok(new { message = $"Submission {submission.Status}.", awardedMarks = submission.AwardedMarks });
    }

    [HttpGet("submissions/versions/{versionId:guid}/download")]
    public async Task<IActionResult> DownloadSubmissionVersion(Guid versionId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var version = await _context.RequirementSubmissionVersions
            .Include(v => v.RequirementSubmission).ThenInclude(s => s!.ProjectTeam)
            .FirstOrDefaultAsync(v => v.Id == versionId && v.CollegeId == collegeId && !v.IsDeleted, ct);
        if (version?.RequirementSubmission?.ProjectTeam == null || string.IsNullOrWhiteSpace(version.StorageKey))
            return NotFound(new { message = "File not found." });

        if (!await _auth.CanViewTeamEvaluationAsync(collegeId, version.RequirementSubmission.ProjectTeam, callerId, ct))
            return Forbid();

        var (stream, contentType) = await _fileStorage.OpenReadAsync(version.StorageKey, ct);
        return File(stream, contentType ?? version.ContentType ?? "application/octet-stream", version.FileName ?? "submission");
    }

    // -------------------------------------------------------------------------
    // 5. Alternative Submission & N/A Exemption Requests
    // -------------------------------------------------------------------------

    [HttpPost("adjustments")]
    [Authorize(Policy = ProjectHubPolicies.StudentOrLead)]
    public async Task<ActionResult<AdjustmentRequestDto>> CreateAdjustment(
        [FromBody] CreateAdjustmentRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await GetStudentActiveTeamAsync(collegeId, callerId, ct);
        if (team == null) return BadRequest(new { message = "You are not assigned to an active project team." });

        var req = await _context.EvaluationRequirements
            .Include(r => r.StageConfig)
            .FirstOrDefaultAsync(r => r.Id == request.RequirementId && r.StageConfigId == request.StageConfigId && r.CollegeId == collegeId && !r.IsDeleted, ct);
        if (req?.StageConfig == null) return NotFound(new { message = "Requirement not found." });

        var lockError = await VerifyStageUnlockedForTeamAsync(collegeId, team, req.StageConfig, ct);
        if (lockError != null) return lockError;

        var isNa = string.Equals(request.RequestType, "NaExemption", StringComparison.OrdinalIgnoreCase);
        if (isNa && !req.AllowExemption)
            return BadRequest(new { message = "N/A exemptions are not permitted for this requirement." });
        if (!isNa && !req.AllowAlternativeSubmission)
            return BadRequest(new { message = "Alternative submissions are not permitted for this requirement." });

        if (string.IsNullOrWhiteSpace(request.Reason) || string.IsNullOrWhiteSpace(request.Justification))
            return BadRequest(new { message = "Reason and project-specific justification are required." });

        var entity = new EvaluationAdjustmentRequest
        {
            CollegeId = collegeId,
            ProjectTeamId = team.Id,
            StageConfigId = req.StageConfigId,
            RequirementId = req.Id,
            RequestType = isNa ? AdjustmentRequestType.NaExemption : AdjustmentRequestType.AlternativeSubmission,
            Status = AdjustmentRequestStatus.PendingReview,
            Reason = request.Reason.Trim(),
            Justification = request.Justification.Trim(),
            ProposedAlternativeTitle = request.ProposedAlternativeTitle?.Trim(),
            ProposedAlternativeDescription = request.ProposedAlternativeDescription?.Trim(),
            RequiresAdminApproval = isNa,
            RequestedByUserId = callerId,
            RequestedAtUtc = DateTime.UtcNow
        };
        _context.EvaluationAdjustmentRequests.Add(entity);
        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, team, ct);

        return Ok(new AdjustmentRequestDto
        {
            Id = entity.Id,
            ProjectTeamId = entity.ProjectTeamId,
            StageConfigId = entity.StageConfigId,
            RequirementId = entity.RequirementId,
            RequirementTitle = req.Title,
            RequestType = entity.RequestType.ToString(),
            Status = entity.Status.ToString(),
            Reason = entity.Reason,
            Justification = entity.Justification,
            ProposedAlternativeTitle = entity.ProposedAlternativeTitle,
            ProposedAlternativeDescription = entity.ProposedAlternativeDescription,
            RequiresAdminApproval = entity.RequiresAdminApproval,
            RequestedAtUtc = entity.RequestedAtUtc
        });
    }

    [HttpPost("adjustments/{adjustmentId:guid}/review")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> ReviewAdjustment(
        Guid adjustmentId,
        [FromBody] ReviewAdjustmentRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var adj = await _context.EvaluationAdjustmentRequests
            .Include(a => a.ProjectTeam)
            .Include(a => a.Requirement)
            .Include(a => a.StageConfig)
            .FirstOrDefaultAsync(a => a.Id == adjustmentId && a.CollegeId == collegeId && !a.IsDeleted, ct);
        if (adj?.ProjectTeam == null || adj.Requirement == null || adj.StageConfig == null)
            return NotFound(new { message = "Adjustment request not found." });

        var track = await _context.AcademicTracks.AsNoTracking().FirstOrDefaultAsync(t => t.Id == adj.ProjectTeam.AcademicTrackId, ct);
        var isAdmin = track != null && await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct);
        var isGuide = adj.ProjectTeam.GuideUserId == callerId;
        if (!isAdmin && !isGuide) return Forbid();

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        var decision = request.Decision.Trim().ToLowerInvariant();
        var prevStatus = adj.Status.ToString();

        if (decision == "recommend" && isGuide)
        {
            adj.Status = AdjustmentRequestStatus.UnderReview;
            adj.GuideReviewedByUserId = callerId;
            adj.GuideReviewedAtUtc = DateTime.UtcNow;
            adj.GuideRemarks = request.Remarks?.Trim();
        }
        else if (decision == "approve")
        {
            if (adj.RequiresAdminApproval && !isAdmin)
                return BadRequest(new { message = "This exemption requires HOD or Coordinator approval. Please recommend it for administrative review." });

            adj.Status = AdjustmentRequestStatus.Approved;
            if (isAdmin)
            {
                adj.AdminReviewedByUserId = callerId;
                adj.AdminReviewedByRole = roleLabel;
                adj.AdminReviewedAtUtc = DateTime.UtcNow;
                adj.AdminRemarks = request.Remarks?.Trim();
            }
            else
            {
                adj.GuideReviewedByUserId = callerId;
                adj.GuideReviewedAtUtc = DateTime.UtcNow;
                adj.GuideRemarks = request.Remarks?.Trim();
            }

            // If N/A exemption approved, mark requirement submission as Exempted (0 free marks)
            if (adj.RequestType == AdjustmentRequestType.NaExemption)
            {
                var sub = await _context.RequirementSubmissions
                    .FirstOrDefaultAsync(s => s.CollegeId == collegeId && s.ProjectTeamId == adj.ProjectTeamId && s.RequirementId == adj.RequirementId && !s.IsDeleted, ct);
                if (sub == null)
                {
                    sub = new RequirementSubmission
                    {
                        CollegeId = collegeId,
                        ProjectTeamId = adj.ProjectTeamId,
                        StageConfigId = adj.StageConfigId,
                        RequirementId = adj.RequirementId,
                        Status = RequirementSubmissionStatus.Exempted,
                        AwardedMarks = 0m,
                        SubmittedByUserId = adj.RequestedByUserId,
                        SubmittedAtUtc = adj.RequestedAtUtc,
                        ReviewedByUserId = callerId,
                        ReviewedByRole = roleLabel,
                        ReviewedAtUtc = DateTime.UtcNow,
                        ReviewerRemarks = $"Exempted: {adj.Reason}"
                    };
                    _context.RequirementSubmissions.Add(sub);
                }
                else
                {
                    sub.Status = RequirementSubmissionStatus.Exempted;
                    sub.AwardedMarks = 0m;
                    sub.ReviewedByUserId = callerId;
                    sub.ReviewedByRole = roleLabel;
                    sub.ReviewedAtUtc = DateTime.UtcNow;
                    sub.ReviewerRemarks = $"Exempted: {adj.Reason}";
                }
            }
        }
        else if (decision == "reject")
        {
            if (string.IsNullOrWhiteSpace(request.Remarks))
                return BadRequest(new { message = "Remarks are required when rejecting an adjustment request." });
            adj.Status = AdjustmentRequestStatus.Rejected;
            if (isAdmin) { adj.AdminReviewedByUserId = callerId; adj.AdminReviewedByRole = roleLabel; adj.AdminReviewedAtUtc = DateTime.UtcNow; adj.AdminRemarks = request.Remarks.Trim(); }
            else { adj.GuideReviewedByUserId = callerId; adj.GuideReviewedAtUtc = DateTime.UtcNow; adj.GuideRemarks = request.Remarks.Trim(); }
        }
        else
        {
            if (string.IsNullOrWhiteSpace(request.Remarks))
                return BadRequest(new { message = "Remarks are required when requesting changes." });
            adj.Status = AdjustmentRequestStatus.ChangesRequested;
            if (isAdmin) { adj.AdminReviewedByUserId = callerId; adj.AdminReviewedByRole = roleLabel; adj.AdminReviewedAtUtc = DateTime.UtcNow; adj.AdminRemarks = request.Remarks.Trim(); }
            else { adj.GuideReviewedByUserId = callerId; adj.GuideReviewedAtUtc = DateTime.UtcNow; adj.GuideRemarks = request.Remarks.Trim(); }
        }

        AddAuditLog(collegeId, adj.ProjectTeam.DepartmentId, adj.ProjectTeam.AcademicTrackId,
            null, null, adj.ProjectTeamId, null, adj.StageConfigId, adj.RequirementId,
            "AdjustmentReviewed", callerId, roleLabel, prevStatus, adj.Status.ToString(), request.Remarks);

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, adj.ProjectTeam, ct);
        return Ok(new { message = $"Adjustment request {adj.Status}." });
    }

    // -------------------------------------------------------------------------
    // 6. Presentation / Viva Evaluation Scoring, Finalization, Scheduling & Reopen
    // -------------------------------------------------------------------------

    [HttpPost("teams/{teamId:guid}/stages/{stageId:guid}/evaluate")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> EvaluateStage(
        Guid teamId,
        Guid stageId,
        [FromBody] SubmitStageEvaluationRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        var stage = await _context.EvaluationStageConfigs
            .Include(s => s.RubricCriteria.Where(c => !c.IsDeleted))
            .FirstOrDefaultAsync(s => s.Id == stageId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (stage == null) return NotFound(new { message = "Evaluation stage not found." });

        if (!await _auth.CanScoreStageAsync(collegeId, team, stage, callerId, ct))
            return Forbid();

        var lockError = await VerifyStageUnlockedForTeamAsync(collegeId, team, stage, ct);
        if (lockError != null) return lockError;

        var track = await _context.AcademicTracks.AsNoTracking().FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId, ct);
        var isAdmin = track != null && await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct);
        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);

        if (request.Publish && !isAdmin)
            return Forbid();

        var existingRecords = await _context.TeamStageEvaluationRecords
            .Where(r => r.CollegeId == collegeId && r.ProjectTeamId == team.Id && r.StageConfigId == stage.Id && !r.IsDeleted)
            .ToListAsync(ct);

        if (existingRecords.Any(r => r.MarksStatus is MarksStatus.Finalized or MarksStatus.Published) && !isAdmin)
            return Conflict(new { message = "Finalized marks cannot be modified without administrative amendment." });

        var criteriaMap = stage.RubricCriteria.ToDictionary(c => c.Id);
        foreach (var entry in request.Scores)
        {
            if (entry.Score < 0)
                return BadRequest(new { message = "Negative marks are not permitted." });

            decimal maxForEntry = stage.MaxMarks;
            if (entry.RubricCriterionId.HasValue)
            {
                if (!criteriaMap.TryGetValue(entry.RubricCriterionId.Value, out var crit))
                    return BadRequest(new { message = "Invalid rubric criterion." });
                maxForEntry = crit.MaxMarks;
            }

            if (entry.Score > maxForEntry)
                return BadRequest(new { message = $"Awarded score ({entry.Score}) exceeds maximum ({maxForEntry})." });

            var targetStatus = request.Publish
                ? MarksStatus.Published
                : request.Finalize
                    ? MarksStatus.Finalized
                    : MarksStatus.ProvisionallyAwarded;

            var existing = existingRecords.FirstOrDefault(r =>
                r.RubricCriterionId == entry.RubricCriterionId &&
                r.StudentUserId == entry.StudentUserId &&
                r.EvaluatorUserId == callerId);

            if (existing != null)
            {
                existing.Score = entry.Score;
                existing.Remarks = entry.Remarks?.Trim() ?? request.Remarks?.Trim();
                existing.MarksStatus = targetStatus;
                existing.EvaluatedAtUtc = DateTime.UtcNow;
                if (request.Finalize || request.Publish)
                {
                    existing.FinalizedByUserId = callerId;
                    existing.FinalizedAtUtc = DateTime.UtcNow;
                }
            }
            else
            {
                _context.TeamStageEvaluationRecords.Add(new TeamStageEvaluationRecord
                {
                    CollegeId = collegeId,
                    ProjectTeamId = team.Id,
                    StageConfigId = stage.Id,
                    RubricCriterionId = entry.RubricCriterionId,
                    StudentUserId = entry.StudentUserId,
                    EvaluatorUserId = callerId,
                    EvaluatorRole = roleLabel,
                    Score = entry.Score,
                    MaxMarks = maxForEntry,
                    Remarks = entry.Remarks?.Trim() ?? request.Remarks?.Trim(),
                    MarksStatus = targetStatus,
                    EvaluatedAtUtc = DateTime.UtcNow,
                    FinalizedByUserId = (request.Finalize || request.Publish) ? callerId : null,
                    FinalizedAtUtc = (request.Finalize || request.Publish) ? DateTime.UtcNow : null
                });
            }
        }

        AddAuditLog(collegeId, team.DepartmentId, team.AcademicTrackId,
            null, null, team.Id, null, stage.Id, null,
            request.Publish ? "MarksPublished" : request.Finalize ? "EvaluationFinalized" : "EvaluationSaved",
            callerId, roleLabel, null,
            JsonSerializer.Serialize(new { ScoreCount = request.Scores.Count, request.Finalize, request.Publish }),
            request.Remarks);

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, team, ct);
        return Ok(new { message = "Evaluation marks saved successfully." });
    }

    [HttpPost("tracks/{trackId:guid}/schedules")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<EvaluationScheduleEntryDto>> UpsertSchedule(
        Guid trackId,
        [FromBody] UpsertEvaluationScheduleRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        var entry = await _context.EvaluationScheduleEntries
            .FirstOrDefaultAsync(s => s.CollegeId == collegeId &&
                                      s.AcademicTrackId == trackId &&
                                      s.StageConfigId == request.StageConfigId &&
                                      s.ProjectTeamId == request.ProjectTeamId &&
                                      !s.IsDeleted, ct);

        if (entry == null)
        {
            entry = new EvaluationScheduleEntry
            {
                CollegeId = collegeId,
                AcademicTrackId = trackId,
                StageConfigId = request.StageConfigId,
                ProjectTeamId = request.ProjectTeamId,
                CreatedByUserId = callerId,
                CreatedByRole = roleLabel
            };
            _context.EvaluationScheduleEntries.Add(entry);
        }

        entry.ScheduledDateUtc = request.ScheduledDateUtc;
        entry.TimeSlot = request.TimeSlot.Trim();
        entry.VenueOrMeetingLink = request.VenueOrMeetingLink.Trim();
        entry.Instructions = request.Instructions?.Trim();
        entry.EvaluationDeadlineUtc = request.EvaluationDeadlineUtc;
        entry.AssignedEvaluatorIdsJson = JsonSerializer.Serialize(request.AssignedEvaluatorIds ?? new List<Guid>());

        await _context.SaveChangesAsync(ct);

        try
        {
            var stageTitle = await _context.EvaluationStageConfigs
                .Where(s => s.Id == request.StageConfigId)
                .Select(s => s.Title)
                .FirstOrDefaultAsync(ct) ?? "Evaluation Stage";

            var targetTeamIds = request.ProjectTeamId.HasValue
                ? new List<Guid> { request.ProjectTeamId.Value }
                : await _context.ProjectTeams
                    .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted)
                    .Select(t => t.Id)
                    .ToListAsync(ct);

            var studentIds = targetTeamIds.Count == 0
                ? new List<Guid>()
                : await _context.TeamMembers
                    .Where(m => m.CollegeId == collegeId && targetTeamIds.Contains(m.ProjectTeamId) && !m.IsDeleted)
                    .Select(m => m.UserId)
                    .Distinct()
                    .ToListAsync(ct);

            if (studentIds.Count > 0)
            {
                await _realtimeNotifier.NotifyUsersAsync(collegeId, studentIds, new TeamFormationRealtimeEvent
                {
                    EventType = "EvaluationScheduled",
                    TeamId = request.ProjectTeamId ?? Guid.Empty,
                    Status = $"{stageTitle}: {entry.ScheduledDateUtc:MMM dd, yyyy} ({entry.TimeSlot}) at {entry.VenueOrMeetingLink}"
                }, ct);
            }
        }
        catch { /* non-blocking notification */ }

        return Ok(new EvaluationScheduleEntryDto
        {
            Id = entry.Id,
            StageConfigId = entry.StageConfigId,
            ProjectTeamId = entry.ProjectTeamId,
            ScheduledDateUtc = entry.ScheduledDateUtc,
            TimeSlot = entry.TimeSlot,
            VenueOrMeetingLink = entry.VenueOrMeetingLink,
            Instructions = entry.Instructions,
            EvaluationDeadlineUtc = entry.EvaluationDeadlineUtc,
            AssignedEvaluatorIds = request.AssignedEvaluatorIds ?? new List<Guid>()
        });
    }

    [HttpPut("teams/{teamId:guid}/stages/{stageId:guid}/customize-requirements")]
    [Authorize(Policy = ProjectHubPolicies.FacultyOrAbove)]
    public async Task<IActionResult> CustomizeStageRequirements(
        Guid teamId,
        Guid stageId,
        [FromBody] CustomizeStageRequirementsRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        var track = await _context.AcademicTracks
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        var isAdmin = track != null && await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct);
        var isGuide = team.GuideUserId == callerId;
        if (!isAdmin && !isGuide) return Forbid();

        var stage = await _context.EvaluationStageConfigs
            .Include(s => s.Requirements.Where(r => !r.IsDeleted && r.FlexibleGroupId == null))
            .FirstOrDefaultAsync(s => s.Id == stageId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (stage == null) return NotFound(new { message = "Evaluation stage not found." });

        var standardReqs = stage.Requirements.OrderBy(r => r.OrderIndex).ToList();
        if (standardReqs.Count == 0)
            return BadRequest(new { message = "This stage has no standard requirements to customize." });

        var existingSubs = await _context.RequirementSubmissions
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == teamId && s.StageConfigId == stageId && !s.IsDeleted)
            .ToListAsync(ct);

        var overrideMap = (request.Overrides ?? new List<RequirementOverrideInput>())
            .ToDictionary(o => o.RequirementId);

        var activeReqs = standardReqs
            .Where(r => !(overrideMap.TryGetValue(r.Id, out var ov) && ov.IsRemoved))
            .ToList();

        if (activeReqs.Count == 0)
            return BadRequest(new { message = "At least one requirement must remain active for the team." });

        // Guardrail: cannot remove an already approved requirement
        foreach (var req in standardReqs)
        {
            if (overrideMap.TryGetValue(req.Id, out var ov) && ov.IsRemoved)
            {
                var sub = existingSubs.FirstOrDefault(s => s.RequirementId == req.Id);
                if (sub?.Status == RequirementSubmissionStatus.Approved)
                    return BadRequest(new { message = $"Cannot remove '{req.Title}' because it has already been approved." });
            }
        }

        var originalGradedSum = standardReqs
            .Where(r => r.EvaluationMethod is RequirementEvaluationMethod.FixedAfterApproval or RequirementEvaluationMethod.ManualMarks)
            .Sum(r => r.MaxMarks);

        var activeGradedReqs = activeReqs
            .Where(r => r.EvaluationMethod is RequirementEvaluationMethod.FixedAfterApproval or RequirementEvaluationMethod.ManualMarks)
            .ToList();

        var newMarksByReqId = new Dictionary<Guid, decimal>();
        if (request.AutoRedistribute && originalGradedSum > 0 && activeGradedReqs.Count > 0)
        {
            var currentSum = activeGradedReqs.Sum(r =>
                overrideMap.TryGetValue(r.Id, out var ov) && ov.CustomMaxMarks.HasValue
                    ? ov.CustomMaxMarks.Value
                    : r.MaxMarks);
            var delta = originalGradedSum - currentSum;

            if (delta != 0m)
            {
                // Distribute delta cleanly in whole/0.5 steps or proportionally without losing marks
                var perItem = Math.Round(delta / activeGradedReqs.Count, 2, MidpointRounding.AwayFromZero);
                decimal distributed = 0m;
                for (int i = 0; i < activeGradedReqs.Count; i++)
                {
                    var r = activeGradedReqs[i];
                    var baseVal = overrideMap.TryGetValue(r.Id, out var ov) && ov.CustomMaxMarks.HasValue
                        ? ov.CustomMaxMarks.Value
                        : r.MaxMarks;
                    var add = (i == activeGradedReqs.Count - 1) ? (delta - distributed) : perItem;
                    distributed += add;
                    newMarksByReqId[r.Id] = Math.Max(0m, baseVal + add);
                }
            }
        }

        foreach (var r in activeGradedReqs)
        {
            if (!newMarksByReqId.ContainsKey(r.Id))
            {
                newMarksByReqId[r.Id] = overrideMap.TryGetValue(r.Id, out var ov) && ov.CustomMaxMarks.HasValue
                    ? ov.CustomMaxMarks.Value
                    : r.MaxMarks;
            }
        }

        if (originalGradedSum > 0 && activeGradedReqs.Count > 0)
        {
            var finalSum = activeGradedReqs.Sum(r => newMarksByReqId[r.Id]);
            if (finalSum != originalGradedSum)
            {
                return BadRequest(new
                {
                    message = $"Adjusted marks ({finalSum:0.##}) must equal the stage requirement total ({originalGradedSum:0.##})."
                });
            }
        }

        var existingOverrides = await _context.TeamRequirementOverrides
            .Where(o => o.CollegeId == collegeId && o.ProjectTeamId == teamId && o.StageConfigId == stageId && !o.IsDeleted)
            .ToListAsync(ct);

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        foreach (var req in standardReqs)
        {
            overrideMap.TryGetValue(req.Id, out var input);
            var isRemoved = input?.IsRemoved ?? false;
            var customTitle = string.IsNullOrWhiteSpace(input?.CustomTitle) || input!.CustomTitle!.Trim() == req.Title
                ? null
                : input.CustomTitle.Trim();
            decimal? customMarks = newMarksByReqId.TryGetValue(req.Id, out var m) && m != req.MaxMarks ? m : null;

            var existing = existingOverrides.FirstOrDefault(o => o.RequirementId == req.Id);
            if (!isRemoved && customTitle == null && customMarks == null)
            {
                if (existing != null) existing.IsDeleted = true;
                continue;
            }

            if (existing == null)
            {
                existing = new TeamRequirementOverride
                {
                    CollegeId = collegeId,
                    ProjectTeamId = teamId,
                    StageConfigId = stageId,
                    RequirementId = req.Id
                };
                _context.TeamRequirementOverrides.Add(existing);
            }

            existing.IsRemoved = isRemoved;
            existing.CustomTitle = customTitle;
            existing.CustomMaxMarks = customMarks;
            existing.Reason = request.Reason?.Trim();
            existing.UpdatedByUserId = callerId;
            existing.UpdatedByRole = roleLabel;
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }

        AddAuditLog(collegeId, team.DepartmentId, team.AcademicTrackId, null, null, teamId, null, stageId, null,
            "TeamRequirementsCustomized", callerId, roleLabel, null,
            JsonSerializer.Serialize(new { RemovedCount = standardReqs.Count - activeReqs.Count, OriginalSum = originalGradedSum }),
            request.Reason);

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, team, ct);

        return Ok(new { message = "Team requirements updated and marks balanced." });
    }

    [HttpPost("teams/{teamId:guid}/stages/{stageId:guid}/reopen")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<IActionResult> ReopenStage(
        Guid teamId,
        Guid stageId,
        [FromBody] ReopenStageRequest request,
        CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        var track = await _context.AcademicTracks.FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && !t.IsDeleted, ct);
        if (track == null || !await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        if (string.IsNullOrWhiteSpace(request.Reason))
            return BadRequest(new { message = "A reason is required to reopen an evaluation stage." });

        var progress = await _context.TeamStageProgresses
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.ProjectTeamId == teamId && p.StageConfigId == stageId && !p.IsDeleted, ct);
        if (progress == null) return NotFound(new { message = "Stage progress record not found." });

        var prevStatus = progress.Status.ToString();
        progress.Status = StageProgressStatus.InProgress;
        progress.ReopenedAtUtc = DateTime.UtcNow;

        if (request.FlagDownstreamStages)
        {
            var stage = await _context.EvaluationStageConfigs.FirstAsync(s => s.Id == stageId, ct);
            var downstreamStageIds = await _context.EvaluationStageConfigs
                .Where(s => s.EvaluationPlanVersionId == progress.EvaluationPlanVersionId && s.OrderIndex > stage.OrderIndex && !s.IsDeleted)
                .Select(s => s.Id)
                .ToListAsync(ct);

            var downstreamProgress = await _context.TeamStageProgresses
                .Where(p => p.CollegeId == collegeId && p.ProjectTeamId == teamId && downstreamStageIds.Contains(p.StageConfigId) && !p.IsDeleted)
                .ToListAsync(ct);
            foreach (var dp in downstreamProgress)
                dp.DownstreamReviewFlagged = true;
        }

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        AddAuditLog(collegeId, team.DepartmentId, track.Id, null, null, teamId, null, stageId, null,
            "StageReopened", callerId, roleLabel, prevStatus, StageProgressStatus.InProgress.ToString(), request.Reason);

        await _context.SaveChangesAsync(ct);
        await RecalculateTeamIfPublishedAsync(collegeId, team, ct);

        return Ok(new { message = "Stage reopened. Historical files and finalized marks have been preserved." });
    }

    // -------------------------------------------------------------------------
    // 7. Analytics Overview, Progress Matrix & Audit Logs
    // -------------------------------------------------------------------------

    [HttpGet("tracks/{trackId:guid}/analytics")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<EvaluationAnalyticsOverviewDto>> GetTrackAnalytics(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var plan = await LoadPlanAsync(collegeId, trackId, ct);
        if (plan == null)
        {
            return Ok(new EvaluationAnalyticsOverviewDto { AcademicTrackId = trackId, TrackName = track.Name });
        }

        var version = GetActiveVersion(plan);
        var stages = version.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex).ToList();

        var teams = await _context.ProjectTeams
            .Include(t => t.GuideUser)
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted)
            .OrderBy(t => t.TeamCode)
            .ToListAsync(ct);

        var teamIds = teams.Select(t => t.Id).ToList();
        var progresses = teamIds.Count == 0 ? new List<TeamStageProgress>() : await _context.TeamStageProgresses
            .Where(p => p.CollegeId == collegeId && teamIds.Contains(p.ProjectTeamId) && p.EvaluationPlanVersionId == version.Id && !p.IsDeleted)
            .ToListAsync(ct);

        var pendingSubs = teamIds.Count == 0 ? 0 : await _context.RequirementSubmissions
            .CountAsync(s => s.CollegeId == collegeId && teamIds.Contains(s.ProjectTeamId) &&
                             (s.Status == RequirementSubmissionStatus.Submitted || s.Status == RequirementSubmissionStatus.UnderReview) && !s.IsDeleted, ct);

        var pendingEx = teamIds.Count == 0 ? 0 : await _context.EvaluationAdjustmentRequests
            .CountAsync(a => a.CollegeId == collegeId && teamIds.Contains(a.ProjectTeamId) &&
                             (a.Status == AdjustmentRequestStatus.PendingReview || a.Status == AdjustmentRequestStatus.UnderReview) && !a.IsDeleted, ct);

        var matrix = teams.Select(team =>
        {
            var tProg = progresses.Where(p => p.ProjectTeamId == team.Id).ToList();
            return new TeamProgressMatrixRowDto
            {
                TeamId = team.Id,
                TeamCode = team.TeamCode,
                TeamName = team.TeamName,
                ProjectTitle = team.Title,
                GuideName = team.GuideUser?.FullName,
                TotalEarnedMarks = tProg.Sum(p => p.FinalMarks),
                DeclaredMaxMarks = plan.DeclaredMaxMarks,
                Stages = stages.Select(st =>
                {
                    var cell = tProg.FirstOrDefault(p => p.StageConfigId == st.Id);
                    return new TeamStageCellDto
                    {
                        StageConfigId = st.Id,
                        StageTitle = st.Title,
                        Status = cell?.Status.ToString() ?? (st.OrderIndex == 1 ? "Available" : "Locked"),
                        IsUnlocked = cell?.IsUnlocked ?? (st.OrderIndex == 1),
                        FinalMarks = cell?.FinalMarks ?? 0m,
                        MaxMarks = st.MaxMarks
                    };
                }).ToList()
            };
        }).ToList();

        var summaries = stages.Select(st => new StageReadinessSummaryDto
        {
            StageConfigId = st.Id,
            OrderIndex = st.OrderIndex,
            StageTitle = st.Title,
            UnlockedTeamsCount = progresses.Count(p => p.StageConfigId == st.Id && p.IsUnlocked),
            CompletedTeamsCount = progresses.Count(p => p.StageConfigId == st.Id && (p.Status == StageProgressStatus.Completed || p.Status == StageProgressStatus.Evaluated))
        }).ToList();

        return Ok(new EvaluationAnalyticsOverviewDto
        {
            AcademicTrackId = trackId,
            TrackName = track.Name,
            TotalParticipatingTeams = teams.Count,
            TeamsAwaitingGuideApproval = progresses.Where(p => p.Status == StageProgressStatus.AwaitingReview).Select(p => p.ProjectTeamId).Distinct().Count(),
            PendingSubmissionsCount = pendingSubs,
            PendingExemptionsCount = pendingEx,
            OverdueRequirementsCount = stages.Count(s => s.SubmissionDeadlineUtc.HasValue && s.SubmissionDeadlineUtc.Value < DateTime.UtcNow),
            CompletedEvaluationsCount = progresses.Count(p => p.Status == StageProgressStatus.Completed || p.Status == StageProgressStatus.Evaluated),
            ResultsPublished = track.ResultsPublished,
            StageSummaries = summaries,
            Matrix = matrix
        });
    }

    [HttpGet("tracks/{trackId:guid}/results")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<DynamicTrackResultsDto>> GetTrackResults(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var plan = await LoadPlanAsync(collegeId, trackId, ct);
        if (plan == null)
        {
            return Ok(new DynamicTrackResultsDto
            {
                AcademicTrackId = trackId,
                TrackName = track.Name,
                ResultsPublished = track.ResultsPublished,
                ResultsPublishedAtUtc = track.ResultsPublishedAtUtc
            });
        }

        var version = GetActiveVersion(plan);
        var stages = version.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex).ToList();
        var gradedStages = stages.Where(s => s.IsGraded && s.MaxMarks > 0).ToList();

        var teams = await _context.ProjectTeams
            .Include(t => t.Members.Where(m => m.IsActive && !m.IsDeleted))
                .ThenInclude(m => m.User)
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted)
            .OrderBy(t => t.TeamCode)
            .ToListAsync(ct);

        var teamIds = teams.Select(t => t.Id).ToList();
        var progresses = teamIds.Count == 0
            ? new List<TeamStageProgress>()
            : await _context.TeamStageProgresses
                .Where(p => p.CollegeId == collegeId && teamIds.Contains(p.ProjectTeamId) && p.EvaluationPlanVersionId == version.Id && !p.IsDeleted)
                .ToListAsync(ct);

        var evalRecords = teamIds.Count == 0
            ? new List<TeamStageEvaluationRecord>()
            : await _context.TeamStageEvaluationRecords
                .Where(r => r.CollegeId == collegeId && teamIds.Contains(r.ProjectTeamId) && !r.IsDeleted)
                .ToListAsync(ct);

        var phasesDto = stages.Select(s => new EvaluationPhaseDto
        {
            Id = s.Id,
            Name = s.Title,
            OrderIndex = s.OrderIndex,
            MaxMarks = s.MaxMarks,
            IsGraded = s.IsGraded,
            EvaluatorType = s.EvaluatorType.ToString()
        }).ToList();

        var rows = new List<StudentPhaseResultRowDto>();
        int pendingTeamsCount = 0;

        foreach (var team in teams)
        {
            var teamProgs = progresses.Where(p => p.ProjectTeamId == team.Id).ToList();
            var teamRecs = evalRecords.Where(r => r.ProjectTeamId == team.Id).ToList();

            var allGradedComplete = gradedStages.Count > 0 && gradedStages.All(st =>
            {
                var prog = teamProgs.FirstOrDefault(p => p.StageConfigId == st.Id);
                return prog != null && (prog.Status == StageProgressStatus.Completed || prog.Status == StageProgressStatus.Evaluated);
            });

            if (!allGradedComplete)
            {
                pendingTeamsCount++;
            }

            foreach (var member in team.Members)
            {
                var phaseScores = new Dictionary<Guid, decimal>();
                decimal totalScore = 0m;

                foreach (var st in stages)
                {
                    decimal stageScore = 0m;
                    var hasIndividualCriteria = st.RubricCriteria.Any(c => !c.IsDeleted && c.ScoringType == CriterionScoringType.Individual);
                    if (hasIndividualCriteria)
                    {
                        var stuRecs = teamRecs.Where(r => r.StageConfigId == st.Id && (r.StudentUserId == member.UserId || r.StudentUserId == null)).ToList();
                        stageScore = stuRecs.Count > 0
                            ? Math.Min(st.MaxMarks, stuRecs.Sum(r => r.Score))
                            : (teamProgs.FirstOrDefault(p => p.StageConfigId == st.Id)?.FinalMarks ?? 0m);
                    }
                    else
                    {
                        stageScore = teamProgs.FirstOrDefault(p => p.StageConfigId == st.Id)?.FinalMarks ?? 0m;
                    }

                    phaseScores[st.Id] = stageScore;
                    if (st.IsGraded)
                    {
                        totalScore += stageScore;
                    }
                }

                var maxTotal = plan.DeclaredMaxMarks > 0 ? plan.DeclaredMaxMarks : gradedStages.Sum(s => s.MaxMarks);
                var pct = maxTotal > 0 ? Math.Round((totalScore / maxTotal) * 100m, 1) : 0m;

                rows.Add(new StudentPhaseResultRowDto
                {
                    StudentUserId = member.UserId,
                    TeamId = team.Id,
                    TeamCode = team.TeamCode,
                    ProjectTitle = team.Title,
                    StudentName = member.User?.FullName ?? "Student",
                    EnrollmentCode = member.User?.EnrollmentOrEmployeeCode ?? string.Empty,
                    PhaseScores = phaseScores,
                    TotalScore = totalScore,
                    MaxTotalScore = maxTotal,
                    Grade = ComputeLetterGrade(pct),
                    IsPassed = pct >= 40m,
                    IsEvaluationComplete = allGradedComplete
                });
            }
        }

        return Ok(new DynamicTrackResultsDto
        {
            AcademicTrackId = trackId,
            TrackName = track.Name,
            ResultsPublished = track.ResultsPublished,
            ResultsPublishedAtUtc = track.ResultsPublishedAtUtc,
            PendingTeamsCount = pendingTeamsCount,
            Phases = phasesDto,
            Rows = rows
        });
    }

    [HttpPost("tracks/{trackId:guid}/publish-results")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<IActionResult> PublishTrackResults(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var plan = await LoadPlanAsync(collegeId, trackId, ct);
        if (plan == null) return BadRequest(new { message = "No evaluation plan configured for this project window." });

        var version = GetActiveVersion(plan);
        var gradedStages = version.Stages.Where(s => !s.IsDeleted && s.IsGraded && s.MaxMarks > 0).ToList();

        var teams = await _context.ProjectTeams
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted)
            .ToListAsync(ct);

        if (teams.Count == 0)
            return BadRequest(new { message = "No teams exist in this project window to publish." });

        var teamIds = teams.Select(t => t.Id).ToList();
        var progresses = await _context.TeamStageProgresses
            .Where(p => p.CollegeId == collegeId && teamIds.Contains(p.ProjectTeamId) && p.EvaluationPlanVersionId == version.Id && !p.IsDeleted)
            .ToListAsync(ct);

        int pendingTeams = 0;
        foreach (var team in teams)
        {
            var tProgs = progresses.Where(p => p.ProjectTeamId == team.Id).ToList();
            var complete = gradedStages.All(st =>
            {
                var p = tProgs.FirstOrDefault(x => x.StageConfigId == st.Id);
                return p != null && (p.Status == StageProgressStatus.Completed || p.Status == StageProgressStatus.Evaluated);
            });
            if (!complete) pendingTeams++;
        }

        if (pendingTeams > 0)
        {
            return BadRequest(new { message = $"Cannot publish results while {pendingTeams} team(s) still have pending or unfinalized stages." });
        }

        track.ResultsPublished = true;
        track.ResultsPublishedAtUtc = DateTime.UtcNow;

        var records = await _context.TeamStageEvaluationRecords
            .Where(r => r.CollegeId == collegeId && teamIds.Contains(r.ProjectTeamId) && !r.IsDeleted)
            .ToListAsync(ct);

        foreach (var rec in records)
        {
            rec.MarksStatus = MarksStatus.Published;
            rec.FinalizedByUserId ??= callerId;
            rec.FinalizedAtUtc ??= DateTime.UtcNow;
        }

        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        AddAuditLog(collegeId, track.DepartmentId, trackId, plan.Id, version.VersionNumber,
            null, null, null, null, "TrackResultsPublished", callerId, roleLabel, null, null,
            $"Published results for {teams.Count} team(s).");

        await _context.SaveChangesAsync(ct);

        return Ok(new { success = true, message = "Results published to students." });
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

    [HttpGet("tracks/{trackId:guid}/audit-logs")]
    [Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
    public async Task<ActionResult<List<EvaluationAuditLogDto>>> GetAuditLogs(Guid trackId, CancellationToken ct)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await _auth.CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return Forbid();

        var logs = await _context.EvaluationAuditLogs
            .Where(l => l.CollegeId == collegeId && l.AcademicTrackId == trackId && !l.IsDeleted)
            .OrderByDescending(l => l.TimestampUtc)
            .Take(100)
            .ToListAsync(ct);

        var userIds = logs.Select(l => l.ActingUserId).Distinct().ToList();
        var userNames = await _context.Users
            .Where(u => userIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FullName, ct);

        return Ok(logs.Select(l => new EvaluationAuditLogDto
        {
            Id = l.Id,
            ActionType = l.ActionType,
            ActingRole = l.ActingRole,
            ActingUserId = l.ActingUserId,
            ActingUserName = userNames.GetValueOrDefault(l.ActingUserId),
            PlanVersionNumber = l.PlanVersionNumber,
            ProjectTeamId = l.ProjectTeamId,
            PreviousValueJson = l.PreviousValueJson,
            NewValueJson = l.NewValueJson,
            Reason = l.Reason,
            TimestampUtc = l.TimestampUtc
        }).ToList());
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private async Task<ProjectTeam?> GetStudentActiveTeamAsync(Guid collegeId, Guid userId, CancellationToken ct)
    {
        var membership = await _context.TeamMembers
            .Include(m => m.ProjectTeam)
            .Where(m => m.CollegeId == collegeId && m.UserId == userId && !m.IsDeleted)
            .OrderByDescending(m => m.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);
        return membership?.ProjectTeam;
    }

    private async Task<ActionResult?> VerifyStageUnlockedForTeamAsync(
        Guid collegeId,
        ProjectTeam team,
        EvaluationStageConfig stage,
        CancellationToken ct)
    {
        var version = await _context.EvaluationPlanVersions
            .Include(v => v.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.Requirements.Where(r => !r.IsDeleted))
            .Include(v => v.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.FlexibleGroups.Where(g => !g.IsDeleted))
            .Include(v => v.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.RubricCriteria.Where(c => !c.IsDeleted))
            .Include(v => v.Dependencies.Where(d => !d.IsDeleted))
            .FirstOrDefaultAsync(v => v.Id == stage.EvaluationPlanVersionId && v.CollegeId == collegeId && !v.IsDeleted, ct);

        if (version == null || version.Status != EvaluationPlanStatus.Published)
            return BadRequest(new { message = "Evaluation plan is not currently published." });

        var plan = await _context.EvaluationPlans.FirstOrDefaultAsync(p => p.Id == version.EvaluationPlanId && !p.IsDeleted, ct);
        var progresses = await _engine.RecalculateTeamProgressAsync(collegeId, team.Id, version, plan?.RoundingPolicy ?? "TwoDecimals", ct);
        await _context.SaveChangesAsync(ct);

        var target = progresses.FirstOrDefault(p => p.StageConfigId == stage.Id);
        if (target != null && !target.IsUnlocked)
        {
            var reasons = JsonSerializer.Deserialize<List<string>>(target.LockReasonsJson) ?? new List<string>();
            return Conflict(new { message = $"Stage '{stage.Title}' is locked.", lockReasons = reasons });
        }

        return null;
    }

    private async Task RecalculateTeamIfPublishedAsync(Guid collegeId, ProjectTeam team, CancellationToken ct)
    {
        if (team.AcademicTrackId == Guid.Empty) return;
        var plan = await LoadPlanAsync(collegeId, team.AcademicTrackId, ct);
        if (plan?.PublishedVersionId == null) return;
        var published = plan.Versions.FirstOrDefault(v => v.Id == plan.PublishedVersionId.Value && !v.IsDeleted);
        if (published == null) return;
        await _engine.RecalculateTeamProgressAsync(collegeId, team.Id, published, plan.RoundingPolicy, ct);
        await _context.SaveChangesAsync(ct);

        try
        {
            var recipientIds = await _context.TeamMembers
                .Where(m => m.CollegeId == collegeId && m.ProjectTeamId == team.Id && m.IsActive && !m.IsDeleted)
                .Select(m => m.UserId)
                .ToListAsync(ct);

            if (team.GuideUserId.HasValue)
                recipientIds.Add(team.GuideUserId.Value);

            var trackCoord = await _context.AcademicTracks
                .Where(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted)
                .Select(t => t.CoordinatorUserId)
                .FirstOrDefaultAsync(ct);
            if (trackCoord.HasValue)
                recipientIds.Add(trackCoord.Value);

            var hodIds = await _context.Users
                .Where(u => u.CollegeId == collegeId && u.Role == UserRole.HOD && u.IsActive && !u.IsDeleted)
                .Select(u => u.Id)
                .ToListAsync(ct);
            recipientIds.AddRange(hodIds);

            var distinctIds = recipientIds.Distinct().ToList();
            if (distinctIds.Count > 0)
            {
                await _realtimeNotifier.NotifyUsersAsync(collegeId, distinctIds, new TeamFormationRealtimeEvent
                {
                    EventType = "EvaluationUpdated",
                    TeamId = team.Id
                }, ct);
            }
        }
        catch { /* non-blocking realtime broadcast */ }
    }

    private async Task<ActionResult<TeamEvaluationJourneyDto>> BuildJourneyResponseAsync(
        Guid collegeId,
        ProjectTeam team,
        Guid callerId,
        bool isStudentCaller,
        CancellationToken ct)
    {
        if (team.AcademicTrackId == Guid.Empty)
            return Ok(new TeamEvaluationJourneyDto { TeamId = team.Id, TeamCode = team.TeamCode, ProjectTitle = team.Title });

        var track = await _context.AcademicTracks
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null)
            return Ok(new TeamEvaluationJourneyDto { TeamId = team.Id, TeamCode = team.TeamCode, ProjectTitle = team.Title });

        var plan = await LoadPlanAsync(collegeId, track.Id, ct);
        if (plan == null)
            return Ok(new TeamEvaluationJourneyDto { TeamId = team.Id, TeamCode = team.TeamCode, ProjectTitle = team.Title, AcademicTrackId = track.Id, TrackName = track.Name });

        var version = plan.PublishedVersionId.HasValue
            ? plan.Versions.FirstOrDefault(v => v.Id == plan.PublishedVersionId.Value && !v.IsDeleted)
            : null;

        if (version == null)
            return Ok(new TeamEvaluationJourneyDto { TeamId = team.Id, TeamCode = team.TeamCode, ProjectTitle = team.Title, AcademicTrackId = track.Id, TrackName = track.Name });

        var publishedStageIds = version.Stages.Where(s => !s.IsDeleted).Select(s => s.Id).ToList();
        var progresses = await _context.TeamStageProgresses
            .AsNoTracking()
            .Where(p => p.CollegeId == collegeId && p.ProjectTeamId == team.Id && !p.IsDeleted && publishedStageIds.Contains(p.StageConfigId))
            .ToListAsync(ct);

        if (progresses.Count < publishedStageIds.Count)
        {
            progresses = await _engine.RecalculateTeamProgressAsync(collegeId, team.Id, version, plan.RoundingPolicy, ct);
            await _context.SaveChangesAsync(ct);
        }

        var submissions = await _context.RequirementSubmissions
            .AsNoTracking()
            .Include(s => s.SubmittedByUser)
            .Include(s => s.ReviewedByUser)
            .Include(s => s.Versions).ThenInclude(v => v.SubmittedByUser)
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == team.Id && !s.IsDeleted)
            .ToListAsync(ct);

        var selections = await _context.TeamArtifactSelections
            .AsNoTracking()
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == team.Id && !s.IsDeleted)
            .ToListAsync(ct);

        var adjustments = await _context.EvaluationAdjustmentRequests
            .AsNoTracking()
            .Include(a => a.RequestedByUser)
            .Where(a => a.CollegeId == collegeId && a.ProjectTeamId == team.Id && !a.IsDeleted)
            .ToListAsync(ct);

        var evalRecords = await _context.TeamStageEvaluationRecords
            .AsNoTracking()
            .Include(r => r.StudentUser)
            .Include(r => r.EvaluatorUser)
            .Where(r => r.CollegeId == collegeId && r.ProjectTeamId == team.Id && !r.IsDeleted)
            .ToListAsync(ct);

        var schedules = await _context.EvaluationScheduleEntries
            .AsNoTracking()
            .Where(s => s.CollegeId == collegeId && s.AcademicTrackId == track.Id &&
                        (s.ProjectTeamId == team.Id || s.ProjectTeamId == null) && !s.IsDeleted)
            .ToListAsync(ct);

        var reqOverrides = await _context.TeamRequirementOverrides
            .AsNoTracking()
            .Where(o => o.CollegeId == collegeId && o.ProjectTeamId == team.Id && !o.IsDeleted)
            .ToListAsync(ct);

        var stageDtos = new List<TeamStageJourneyDto>();
        decimal publishedEarned = 0m;
        decimal provisionalEarned = 0m;

        foreach (var st in version.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex))
        {
            var prog = progresses.First(p => p.StageConfigId == st.Id);
            var lockReasons = JsonSerializer.Deserialize<List<string>>(prog.LockReasonsJson) ?? new List<string>();
            var canScore = !isStudentCaller && await _auth.CanScoreStageAsync(collegeId, team, st, callerId, ct);

            var stEvalRecords = evalRecords.Where(r => r.StageConfigId == st.Id).ToList();
            if (isStudentCaller)
            {
                stEvalRecords = stEvalRecords.Where(r =>
                    (r.MarksStatus == MarksStatus.Published || track.ResultsPublished) &&
                    (r.StudentUserId == null || r.StudentUserId == callerId)).ToList();
            }

            if (track.ResultsPublished || prog.MarksStatus == MarksStatus.Published)
                publishedEarned += prog.FinalMarks;
            provisionalEarned += prog.FinalMarks;

            var sched = schedules.FirstOrDefault(s => s.StageConfigId == st.Id && s.ProjectTeamId == team.Id)
                     ?? schedules.FirstOrDefault(s => s.StageConfigId == st.Id && s.ProjectTeamId == null);

            stageDtos.Add(new TeamStageJourneyDto
            {
                StageConfigId = st.Id,
                OrderIndex = st.OrderIndex,
                Title = st.Title,
                Description = st.Description,
                Instructions = st.Instructions,
                StageType = st.StageType.ToString(),
                EvaluatorType = st.EvaluatorType.ToString(),
                IsGraded = st.IsGraded,
                OriginalMaxMarks = prog.OriginalMaxMarks,
                ApplicableMaxMarks = prog.ApplicableMaxMarks,
                EarnedMarks = prog.EarnedMarks,
                NormalizedMarks = prog.NormalizedMarks,
                FinalMarks = (isStudentCaller && !track.ResultsPublished && prog.MarksStatus != MarksStatus.Published && st.RubricCriteria.Any())
                    ? 0m
                    : prog.FinalMarks,
                MarksStatus = prog.MarksStatus.ToString(),
                Status = prog.Status.ToString(),
                IsUnlocked = prog.IsUnlocked,
                LockReasons = lockReasons,
                StartDateUtc = st.StartDateUtc,
                SubmissionDeadlineUtc = st.SubmissionDeadlineUtc,
                EvaluationDateUtc = st.EvaluationDateUtc,
                DownstreamReviewFlagged = prog.DownstreamReviewFlagged,
                CanCurrentUserScore = canScore,
                Requirements = st.Requirements
                    .Where(r => !r.IsDeleted && r.FlexibleGroupId == null)
                    .OrderBy(r => r.OrderIndex)
                    .Where(r => !isStudentCaller || reqOverrides.FirstOrDefault(o => o.RequirementId == r.Id)?.IsRemoved != true)
                    .Select(r =>
                {
                    var ov = reqOverrides.FirstOrDefault(o => o.RequirementId == r.Id);
                    var dto = MapRequirementDto(r);
                    if (ov != null)
                    {
                        if (!string.IsNullOrWhiteSpace(ov.CustomTitle)) dto.Title = ov.CustomTitle;
                        if (ov.CustomMaxMarks.HasValue) dto.MaxMarks = ov.CustomMaxMarks.Value;
                    }
                    var sub = submissions.FirstOrDefault(s => s.RequirementId == r.Id);
                    var adj = adjustments.Where(a => a.RequirementId == r.Id).OrderByDescending(a => a.RequestedAtUtc).FirstOrDefault();
                    return new RequirementStatusDto
                    {
                        Requirement = dto,
                        Submission = sub == null ? null : MapSubmissionDto(sub),
                        IsRemovedForTeam = ov?.IsRemoved ?? false,
                        IsCustomizedForTeam = ov != null && (!ov.IsRemoved && (!string.IsNullOrWhiteSpace(ov.CustomTitle) || ov.CustomMaxMarks.HasValue)),
                        OriginalMaxMarks = r.MaxMarks,
                        OverrideReason = ov?.Reason,
                        ActiveAdjustment = adj == null ? null : new AdjustmentRequestDto
                        {
                            Id = adj.Id,
                            ProjectTeamId = adj.ProjectTeamId,
                            StageConfigId = adj.StageConfigId,
                            RequirementId = adj.RequirementId,
                            RequirementTitle = r.Title,
                            RequestType = adj.RequestType.ToString(),
                            Status = adj.Status.ToString(),
                            Reason = adj.Reason,
                            Justification = adj.Justification,
                            ProposedAlternativeTitle = adj.ProposedAlternativeTitle,
                            ProposedAlternativeDescription = adj.ProposedAlternativeDescription,
                            RequiresAdminApproval = adj.RequiresAdminApproval,
                            RequestedByName = adj.RequestedByUser?.FullName ?? "Student",
                            RequestedAtUtc = adj.RequestedAtUtc,
                            GuideRemarks = adj.GuideRemarks,
                            AdminRemarks = adj.AdminRemarks
                        }
                    };
                }).ToList(),
                FlexibleGroups = st.FlexibleGroups.Where(g => !g.IsDeleted).Select(g =>
                {
                    var grpSel = selections.Where(s => s.FlexibleGroupId == g.Id).ToList();
                    var grpDtos = grpSel.Select(sel =>
                    {
                        var selSub = submissions.FirstOrDefault(s => s.ArtifactSelectionId == sel.Id);
                        return new TeamArtifactSelectionDto
                        {
                            Id = sel.Id,
                            FlexibleGroupId = sel.FlexibleGroupId,
                            ArtifactKey = sel.ArtifactKey,
                            ArtifactLabel = sel.ArtifactLabel,
                            IsCustom = sel.IsCustom,
                            Justification = sel.Justification,
                            ApprovalStatus = sel.ApprovalStatus.ToString(),
                            ReviewerRemarks = sel.ReviewerRemarks,
                            Submission = selSub == null ? null : MapSubmissionDto(selSub)
                        };
                    }).ToList();
                    var approvedCount = grpDtos.Count(d => d.Submission?.Status == "Approved");
                    return new FlexibleGroupStatusDto
                    {
                        Group = MapGroupDto(g),
                        Selections = grpDtos,
                        ApprovedCount = approvedCount,
                        EarnedMarks = Math.Min(approvedCount * g.MarksPerArtifact, g.MaxMarks),
                        IsCompleted = approvedCount >= g.MinRequiredSelections
                    };
                }).ToList(),
                RubricCriteria = st.RubricCriteria.Where(c => !c.IsDeleted).OrderBy(c => c.OrderIndex).Select(c => new EvaluationStageRubricCriterionDto
                {
                    Id = c.Id,
                    OrderIndex = c.OrderIndex,
                    Title = c.Title,
                    Description = c.Description,
                    MaxMarks = c.MaxMarks,
                    ScoringType = c.ScoringType.ToString()
                }).ToList(),
                EvaluationRecords = stEvalRecords.Select(r => new StageEvaluationRecordDto
                {
                    Id = r.Id,
                    RubricCriterionId = r.RubricCriterionId,
                    StudentUserId = r.StudentUserId,
                    StudentName = r.StudentUser?.FullName,
                    EvaluatorName = r.EvaluatorUser?.FullName ?? "Evaluator",
                    EvaluatorRole = r.EvaluatorRole,
                    Score = r.Score,
                    MaxMarks = r.MaxMarks,
                    Remarks = r.Remarks,
                    MarksStatus = r.MarksStatus.ToString(),
                    EvaluatedAtUtc = r.EvaluatedAtUtc
                }).ToList(),
                Schedule = sched == null ? null : new EvaluationScheduleEntryDto
                {
                    Id = sched.Id,
                    StageConfigId = sched.StageConfigId,
                    ProjectTeamId = sched.ProjectTeamId,
                    ScheduledDateUtc = sched.ScheduledDateUtc,
                    TimeSlot = sched.TimeSlot,
                    VenueOrMeetingLink = sched.VenueOrMeetingLink,
                    Instructions = sched.Instructions,
                    EvaluationDeadlineUtc = sched.EvaluationDeadlineUtc,
                    AssignedEvaluatorIds = JsonSerializer.Deserialize<List<Guid>>(sched.AssignedEvaluatorIdsJson) ?? new List<Guid>()
                }
            });
        }

        var teamMembers = await _context.TeamMembers
            .Include(m => m.User)
            .Where(m => m.CollegeId == collegeId && m.ProjectTeamId == team.Id && m.IsActive && !m.IsDeleted)
            .OrderByDescending(m => m.IsTeamLead)
            .ThenBy(m => m.User!.FullName)
            .Select(m => new TeamJourneyMemberDto
            {
                UserId = m.UserId,
                FullName = m.User != null ? m.User.FullName : "Student",
                IsLead = m.IsTeamLead
            })
            .ToListAsync(ct);

        return Ok(new TeamEvaluationJourneyDto
        {
            TeamId = team.Id,
            TeamCode = team.TeamCode,
            TeamName = team.TeamName,
            ProjectTitle = team.Title,
            AcademicTrackId = track.Id,
            TrackName = track.Name,
            PlanVersionNumber = version.VersionNumber,
            DeclaredMaxMarks = plan.DeclaredMaxMarks,
            PublishedMarksEarned = publishedEarned,
            ProvisionalMarksEarned = isStudentCaller ? publishedEarned : provisionalEarned,
            ResultsPublished = track.ResultsPublished,
            Members = teamMembers,
            Stages = stageDtos
        });
    }

    private async Task<EvaluationPlan?> LoadPlanAsync(Guid collegeId, Guid trackId, CancellationToken ct)
    {
        return await _context.EvaluationPlans
            .AsSplitQuery()
            .Include(p => p.Versions.Where(v => !v.IsDeleted)).ThenInclude(v => v.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.Requirements.Where(r => !r.IsDeleted))
            .Include(p => p.Versions.Where(v => !v.IsDeleted)).ThenInclude(v => v.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.FlexibleGroups.Where(g => !g.IsDeleted))
            .Include(p => p.Versions.Where(v => !v.IsDeleted)).ThenInclude(v => v.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.RubricCriteria.Where(c => !c.IsDeleted))
            .Include(p => p.Versions.Where(v => !v.IsDeleted)).ThenInclude(v => v.Dependencies.Where(d => !d.IsDeleted))
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId && !p.IsDeleted, ct);
    }

    private async Task<EvaluationPlan> CreateInitialPlanAsync(
        Guid collegeId,
        AcademicTrack track,
        Guid callerId,
        SaveEvaluationPlanRequest request,
        CancellationToken ct)
    {
        var roleLabel = _auth.GetEffectiveRoleLabel(track, callerId);
        var plan = new EvaluationPlan
        {
            CollegeId = collegeId,
            DepartmentId = track.DepartmentId ?? Guid.Empty,
            AcademicTrackId = track.Id,
            SemesterTermId = track.SemesterTermId,
            Title = string.IsNullOrWhiteSpace(request.Title) ? $"{track.Name} — Evaluation Plan" : request.Title.Trim(),
            Description = request.Description?.Trim(),
            TemplateKey = string.IsNullOrWhiteSpace(request.TemplateKey) ? "engineering-default" : request.TemplateKey.Trim(),
            Status = EvaluationPlanStatus.Draft,
            CurrentVersionNumber = 1,
            DeclaredMaxMarks = request.DeclaredMaxMarks,
            RoundingPolicy = string.IsNullOrWhiteSpace(request.RoundingPolicy) ? "TwoDecimals" : request.RoundingPolicy,
            CreatedByUserId = callerId,
            CreatedByRole = roleLabel
        };
        _context.EvaluationPlans.Add(plan);
        await _context.SaveChangesAsync(ct);

        var version = new EvaluationPlanVersion
        {
            CollegeId = collegeId,
            EvaluationPlanId = plan.Id,
            VersionNumber = 1,
            Status = EvaluationPlanStatus.Draft,
            ChangeSummary = request.ChangeSummary?.Trim() ?? "Initial draft created.",
            CreatedByUserId = callerId,
            CreatedByRole = roleLabel
        };
        _context.EvaluationPlanVersions.Add(version);
        await _context.SaveChangesAsync(ct);

        await ReplaceVersionContentsAsync(collegeId, version, request, ct);
        AddAuditLog(collegeId, track.DepartmentId, track.Id, plan.Id, 1, null, null, null, null,
            "PlanCreated", callerId, roleLabel, null, JsonSerializer.Serialize(new { plan.Title, plan.TemplateKey }), "Created evaluation plan.");
        await _context.SaveChangesAsync(ct);

        return (await LoadPlanAsync(collegeId, track.Id, ct))!;
    }

    private async Task ReplaceVersionContentsAsync(
        Guid collegeId,
        EvaluationPlanVersion version,
        SaveEvaluationPlanRequest request,
        CancellationToken ct)
    {
        var oldStages = await _context.EvaluationStageConfigs
            .Include(s => s.Requirements)
            .Include(s => s.FlexibleGroups)
            .Include(s => s.RubricCriteria)
            .Where(s => s.EvaluationPlanVersionId == version.Id && !s.IsDeleted)
            .ToListAsync(ct);

        foreach (var s in oldStages)
        {
            s.IsDeleted = true;
            foreach (var r in s.Requirements) r.IsDeleted = true;
            foreach (var g in s.FlexibleGroups) g.IsDeleted = true;
            foreach (var c in s.RubricCriteria) c.IsDeleted = true;
        }

        var oldDeps = await _context.StageDependencies
            .Where(d => d.EvaluationPlanVersionId == version.Id && !d.IsDeleted)
            .ToListAsync(ct);
        foreach (var d in oldDeps) d.IsDeleted = true;

        var stageMapByOrder = new Dictionary<int, EvaluationStageConfig>();
        for (int i = 0; i < request.Stages.Count; i++)
        {
            var sIn = request.Stages[i];
            var order = sIn.OrderIndex > 0 ? sIn.OrderIndex : i + 1;

            var stage = new EvaluationStageConfig
            {
                CollegeId = collegeId,
                EvaluationPlanVersionId = version.Id,
                OrderIndex = order,
                Title = sIn.Title.Trim(),
                Description = sIn.Description?.Trim(),
                Instructions = sIn.Instructions?.Trim(),
                StageType = Enum.TryParse<EvaluationStageType>(sIn.StageType, true, out var stType) ? stType : EvaluationStageType.Custom,
                EvaluatorType = Enum.TryParse<PhaseEvaluatorType>(sIn.EvaluatorType, true, out var evType) ? evType : PhaseEvaluatorType.FacultyGuide,
                ReviewerRole = Enum.TryParse<EvaluationReviewerRole>(sIn.ReviewerRole, true, out var revRole) ? revRole : EvaluationReviewerRole.FacultyGuide,
                IsGraded = sIn.IsGraded,
                MaxMarks = sIn.MaxMarks,
                AssessmentScope = string.IsNullOrWhiteSpace(sIn.AssessmentScope) ? "Team" : sIn.AssessmentScope,
                ImplementationTargetPct = sIn.ImplementationTargetPct,
                StartDateUtc = sIn.StartDateUtc,
                SubmissionDeadlineUtc = sIn.SubmissionDeadlineUtc,
                EvaluationDateUtc = sIn.EvaluationDateUtc,
                LateSubmissionPolicy = Enum.TryParse<LateSubmissionPolicy>(sIn.LateSubmissionPolicy, true, out var latePol) ? latePol : LateSubmissionPolicy.AllowNoPenalty,
                AllowResubmission = sIn.AllowResubmission,
                AllowReopening = sIn.AllowReopening,
                ExemptionPolicy = Enum.TryParse<ExemptionMarkingPolicy>(sIn.ExemptionPolicy, true, out var exPol) ? exPol : ExemptionMarkingPolicy.EquivalentAlternative,
                MultiEvaluatorPolicy = Enum.TryParse<MultiEvaluatorAggregationPolicy>(sIn.MultiEvaluatorPolicy, true, out var multiPol) ? multiPol : MultiEvaluatorAggregationPolicy.Average
            };

            foreach (var gIn in sIn.FlexibleGroups)
            {
                var grp = new FlexibleRequirementGroup
                {
                    CollegeId = collegeId,
                    Name = gIn.Name.Trim(),
                    Description = gIn.Description?.Trim(),
                    MaxMarks = gIn.MaxMarks,
                    MinRequiredSelections = gIn.MinRequiredSelections,
                    MaxAllowedSelections = gIn.MaxAllowedSelections,
                    MarksPerArtifact = gIn.MarksPerArtifact,
                    AvailableOptionsJson = JsonSerializer.Serialize(gIn.AvailableOptions ?? EvaluationTemplateFactory.DefaultTechnicalArtifactOptions),
                    AllowCustomArtifacts = gIn.AllowCustomArtifacts,
                    AllowAlternatives = gIn.AllowAlternatives,
                    AllowExemptions = gIn.AllowExemptions,
                    RequireSelectionApproval = gIn.RequireSelectionApproval,
                    BlocksNextStage = gIn.BlocksNextStage,
                    ReviewerRole = Enum.TryParse<EvaluationReviewerRole>(gIn.ReviewerRole, true, out var gRev) ? gRev : EvaluationReviewerRole.FacultyGuide,
                    EvaluationMethod = RequirementEvaluationMethod.FlexibleGroup
                };
                stage.FlexibleGroups.Add(grp);

                // Create a backing requirement entry for flexible group submissions
                stage.Requirements.Add(new EvaluationRequirement
                {
                    CollegeId = collegeId,
                    FlexibleGroup = grp,
                    OrderIndex = 99,
                    Title = $"{grp.Name} Artifact Upload",
                    Description = grp.Description,
                    RequirementType = RequirementType.TechnicalArtifact,
                    EvaluationMethod = RequirementEvaluationMethod.FlexibleGroup,
                    MaxMarks = grp.MaxMarks,
                    IsMandatory = grp.BlocksNextStage,
                    BlocksNextStage = grp.BlocksNextStage,
                    AllowedFormats = "pdf,png,jpg,jpeg,svg,docx",
                    AllowFileSubmission = true,
                    AllowUrlSubmission = true,
                    ReviewerRole = grp.ReviewerRole,
                    EvaluatorRole = grp.ReviewerRole
                });
            }

            for (int rIdx = 0; rIdx < sIn.Requirements.Count; rIdx++)
            {
                var rIn = sIn.Requirements[rIdx];
                if (rIn.FlexibleGroupId.HasValue) continue;
                stage.Requirements.Add(new EvaluationRequirement
                {
                    CollegeId = collegeId,
                    OrderIndex = rIn.OrderIndex > 0 ? rIn.OrderIndex : rIdx + 1,
                    Title = rIn.Title.Trim(),
                    Description = rIn.Description?.Trim(),
                    Instructions = rIn.Instructions?.Trim(),
                    RequirementType = Enum.TryParse<RequirementType>(rIn.RequirementType, true, out var rType) ? rType : RequirementType.Document,
                    EvaluationMethod = Enum.TryParse<RequirementEvaluationMethod>(rIn.EvaluationMethod, true, out var eMeth) ? eMeth : RequirementEvaluationMethod.FixedAfterApproval,
                    MaxMarks = rIn.MaxMarks,
                    IsMandatory = rIn.IsMandatory,
                    BlocksNextStage = rIn.BlocksNextStage,
                    ConditionalApplicabilityRule = rIn.ConditionalApplicabilityRule,
                    AllowedFormats = string.IsNullOrWhiteSpace(rIn.AllowedFormats) ? "pdf,docx" : rIn.AllowedFormats,
                    MaxFileSizeBytes = rIn.MaxFileSizeBytes > 0 ? rIn.MaxFileSizeBytes : 25 * 1024 * 1024,
                    MaxFileCount = rIn.MaxFileCount > 0 ? rIn.MaxFileCount : 1,
                    AllowFileSubmission = rIn.AllowFileSubmission,
                    AllowUrlSubmission = rIn.AllowUrlSubmission,
                    AllowTextSubmission = rIn.AllowTextSubmission,
                    AllowExistingDeliverableRef = rIn.AllowExistingDeliverableRef,
                    ReviewerRole = Enum.TryParse<EvaluationReviewerRole>(rIn.ReviewerRole, true, out var rRev) ? rRev : EvaluationReviewerRole.FacultyGuide,
                    EvaluatorRole = Enum.TryParse<EvaluationReviewerRole>(rIn.EvaluatorRole, true, out var rEv) ? rEv : EvaluationReviewerRole.FacultyGuide,
                    AssessmentScope = string.IsNullOrWhiteSpace(rIn.AssessmentScope) ? "Team" : rIn.AssessmentScope,
                    OpeningDateUtc = rIn.OpeningDateUtc,
                    DeadlineUtc = rIn.DeadlineUtc,
                    AllowResubmission = rIn.AllowResubmission,
                    AllowAlternativeSubmission = rIn.AllowAlternativeSubmission,
                    AllowExemption = rIn.AllowExemption
                });
            }

            for (int cIdx = 0; cIdx < sIn.RubricCriteria.Count; cIdx++)
            {
                var cIn = sIn.RubricCriteria[cIdx];
                stage.RubricCriteria.Add(new EvaluationStageRubricCriterion
                {
                    CollegeId = collegeId,
                    OrderIndex = cIn.OrderIndex > 0 ? cIn.OrderIndex : cIdx + 1,
                    Title = cIn.Title.Trim(),
                    Description = cIn.Description?.Trim(),
                    MaxMarks = cIn.MaxMarks,
                    ScoringType = Enum.TryParse<CriterionScoringType>(cIn.ScoringType, true, out var sc) ? sc : CriterionScoringType.Team
                });
            }

            _context.EvaluationStageConfigs.Add(stage);
            stageMapByOrder[order] = stage;
        }

        await _context.SaveChangesAsync(ct);

        foreach (var dIn in request.Dependencies ?? new List<StageDependencyDto>())
        {
            var targetStage = dIn.StageOrderIndex.HasValue && stageMapByOrder.TryGetValue(dIn.StageOrderIndex.Value, out var ts)
                ? ts
                : stageMapByOrder.Values.FirstOrDefault(s => s.Id == dIn.StageConfigId);
            if (targetStage == null) continue;

            Guid? prereqId = null;
            if (dIn.PrerequisiteStageOrderIndex.HasValue && stageMapByOrder.TryGetValue(dIn.PrerequisiteStageOrderIndex.Value, out var ps))
                prereqId = ps.Id;
            else if (dIn.PrerequisiteStageConfigId.HasValue)
                prereqId = dIn.PrerequisiteStageConfigId;

            _context.StageDependencies.Add(new StageDependency
            {
                CollegeId = collegeId,
                EvaluationPlanVersionId = version.Id,
                StageConfigId = targetStage.Id,
                DependencyType = Enum.TryParse<DependencyType>(dIn.DependencyType, true, out var depType) ? depType : DependencyType.PreviousStageCompleted,
                PrerequisiteStageConfigId = prereqId,
                PrerequisiteRequirementId = dIn.PrerequisiteRequirementId,
                PrerequisiteGroupId = dIn.PrerequisiteGroupId,
                MinimumMarks = dIn.MinimumMarks,
                UnlockDateUtc = dIn.UnlockDateUtc,
                IsBlocking = dIn.IsBlocking,
                Description = dIn.Description?.Trim()
            });
        }
    }

    private void AddAuditLog(
        Guid collegeId, Guid? deptId, Guid? trackId, Guid? planId, int? versionNum,
        Guid? teamId, Guid? studentId, Guid? stageId, Guid? reqId,
        string actionType, Guid actingUserId, string actingRole,
        string? prevJson, string? newJson, string? reason)
    {
        _context.EvaluationAuditLogs.Add(new EvaluationAuditLog
        {
            CollegeId = collegeId,
            DepartmentId = deptId,
            AcademicTrackId = trackId,
            EvaluationPlanId = planId,
            PlanVersionNumber = versionNum,
            ProjectTeamId = teamId,
            StudentUserId = studentId,
            StageConfigId = stageId,
            RequirementId = reqId,
            ActionType = actionType,
            ActingUserId = actingUserId,
            ActingRole = actingRole,
            PreviousValueJson = prevJson,
            NewValueJson = newJson,
            Reason = reason?.Trim(),
            TimestampUtc = DateTime.UtcNow
        });
    }

    private static EvaluationPlanVersion GetActiveVersion(EvaluationPlan plan) =>
        plan.Versions.Where(v => !v.IsDeleted && v.Status == EvaluationPlanStatus.Draft).OrderByDescending(v => v.VersionNumber).FirstOrDefault()
        ?? plan.Versions.Where(v => !v.IsDeleted && v.Status == EvaluationPlanStatus.Published).OrderByDescending(v => v.VersionNumber).FirstOrDefault()
        ?? plan.Versions.Where(v => !v.IsDeleted).OrderByDescending(v => v.VersionNumber).First();

    private static EvaluationPlanDetailDto MapPlanDetail(EvaluationPlan plan, AcademicTrack track)
    {
        var active = GetActiveVersion(plan);
        return new EvaluationPlanDetailDto
        {
            Id = plan.Id,
            DepartmentId = plan.DepartmentId,
            AcademicTrackId = plan.AcademicTrackId,
            TrackName = track.Name,
            AcademicYear = track.AcademicYear,
            SemesterName = track.SemesterTerm?.SemesterName,
            Title = plan.Title,
            Description = plan.Description,
            TemplateKey = plan.TemplateKey,
            Status = plan.Status.ToString(),
            CurrentVersionNumber = plan.CurrentVersionNumber,
            PublishedVersionId = plan.PublishedVersionId,
            DeclaredMaxMarks = plan.DeclaredMaxMarks,
            RoundingPolicy = plan.RoundingPolicy,
            ResultsPublished = track.ResultsPublished,
            ResultsPublishedAtUtc = track.ResultsPublishedAtUtc,
            ActiveVersion = MapVersionDto(active),
            Versions = plan.Versions.Where(v => !v.IsDeleted).OrderByDescending(v => v.VersionNumber).Select(v => new EvaluationPlanVersionSummaryDto
            {
                Id = v.Id,
                VersionNumber = v.VersionNumber,
                Status = v.Status.ToString(),
                ChangeSummary = v.ChangeSummary,
                PublishedAtUtc = v.PublishedAtUtc,
                CreatedByRole = v.CreatedByRole
            }).ToList()
        };
    }

    private static EvaluationPlanVersionDto MapVersionDto(EvaluationPlanVersion v)
    {
        var stages = v.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex).ToList();
        var orderMap = stages.ToDictionary(s => s.Id, s => s.OrderIndex);
        return new EvaluationPlanVersionDto
        {
            Id = v.Id,
            VersionNumber = v.VersionNumber,
            Status = v.Status.ToString(),
            ChangeSummary = v.ChangeSummary,
            Stages = stages.Select(s => new EvaluationStageConfigDto
            {
                Id = s.Id,
                OrderIndex = s.OrderIndex,
                Title = s.Title,
                Description = s.Description,
                Instructions = s.Instructions,
                StageType = s.StageType.ToString(),
                EvaluatorType = s.EvaluatorType.ToString(),
                ReviewerRole = s.ReviewerRole.ToString(),
                IsGraded = s.IsGraded,
                MaxMarks = s.MaxMarks,
                AssessmentScope = s.AssessmentScope,
                ImplementationTargetPct = s.ImplementationTargetPct,
                StartDateUtc = s.StartDateUtc,
                SubmissionDeadlineUtc = s.SubmissionDeadlineUtc,
                EvaluationDateUtc = s.EvaluationDateUtc,
                LateSubmissionPolicy = s.LateSubmissionPolicy.ToString(),
                AllowResubmission = s.AllowResubmission,
                AllowReopening = s.AllowReopening,
                ExemptionPolicy = s.ExemptionPolicy.ToString(),
                MultiEvaluatorPolicy = s.MultiEvaluatorPolicy.ToString(),
                FlexibleGroups = s.FlexibleGroups.Where(g => !g.IsDeleted).Select(MapGroupDto).ToList(),
                Requirements = s.Requirements.Where(r => !r.IsDeleted).OrderBy(r => r.OrderIndex).Select(MapRequirementDto).ToList(),
                RubricCriteria = s.RubricCriteria.Where(c => !c.IsDeleted).OrderBy(c => c.OrderIndex).Select(c => new EvaluationStageRubricCriterionDto
                {
                    Id = c.Id,
                    OrderIndex = c.OrderIndex,
                    Title = c.Title,
                    Description = c.Description,
                    MaxMarks = c.MaxMarks,
                    ScoringType = c.ScoringType.ToString()
                }).ToList()
            }).ToList(),
            Dependencies = v.Dependencies.Where(d => !d.IsDeleted).Select(d => new StageDependencyDto
            {
                Id = d.Id,
                StageConfigId = d.StageConfigId,
                StageOrderIndex = orderMap.GetValueOrDefault(d.StageConfigId),
                DependencyType = d.DependencyType.ToString(),
                PrerequisiteStageConfigId = d.PrerequisiteStageConfigId,
                PrerequisiteStageOrderIndex = d.PrerequisiteStageConfigId.HasValue ? orderMap.GetValueOrDefault(d.PrerequisiteStageConfigId.Value) : null,
                PrerequisiteRequirementId = d.PrerequisiteRequirementId,
                PrerequisiteGroupId = d.PrerequisiteGroupId,
                MinimumMarks = d.MinimumMarks,
                UnlockDateUtc = d.UnlockDateUtc,
                IsBlocking = d.IsBlocking,
                Description = d.Description
            }).ToList()
        };
    }

    private static SaveEvaluationPlanRequest MapVersionToSaveRequest(EvaluationPlan plan, EvaluationPlanVersion v)
    {
        var dto = MapVersionDto(v);
        return new SaveEvaluationPlanRequest
        {
            Title = plan.Title,
            Description = plan.Description,
            TemplateKey = plan.TemplateKey,
            DeclaredMaxMarks = plan.DeclaredMaxMarks,
            RoundingPolicy = plan.RoundingPolicy,
            ChangeSummary = v.ChangeSummary,
            Stages = dto.Stages,
            Dependencies = dto.Dependencies
        };
    }

    private static FlexibleRequirementGroupDto MapGroupDto(FlexibleRequirementGroup g) => new()
    {
        Id = g.Id,
        Name = g.Name,
        Description = g.Description,
        MaxMarks = g.MaxMarks,
        MinRequiredSelections = g.MinRequiredSelections,
        MaxAllowedSelections = g.MaxAllowedSelections,
        MarksPerArtifact = g.MarksPerArtifact,
        AvailableOptions = JsonSerializer.Deserialize<List<string>>(g.AvailableOptionsJson) ?? new List<string>(),
        AllowCustomArtifacts = g.AllowCustomArtifacts,
        AllowAlternatives = g.AllowAlternatives,
        AllowExemptions = g.AllowExemptions,
        RequireSelectionApproval = g.RequireSelectionApproval,
        BlocksNextStage = g.BlocksNextStage,
        ReviewerRole = g.ReviewerRole.ToString(),
        EvaluationMethod = g.EvaluationMethod.ToString()
    };

    private static EvaluationRequirementDto MapRequirementDto(EvaluationRequirement r) => new()
    {
        Id = r.Id,
        FlexibleGroupId = r.FlexibleGroupId,
        OrderIndex = r.OrderIndex,
        Title = r.Title,
        Description = r.Description,
        Instructions = r.Instructions,
        RequirementType = r.RequirementType.ToString(),
        EvaluationMethod = r.EvaluationMethod.ToString(),
        MaxMarks = r.MaxMarks,
        IsMandatory = r.IsMandatory,
        BlocksNextStage = r.BlocksNextStage,
        ConditionalApplicabilityRule = r.ConditionalApplicabilityRule,
        AllowedFormats = r.AllowedFormats,
        MaxFileSizeBytes = r.MaxFileSizeBytes,
        MaxFileCount = r.MaxFileCount,
        AllowFileSubmission = r.AllowFileSubmission,
        AllowUrlSubmission = r.AllowUrlSubmission,
        AllowTextSubmission = r.AllowTextSubmission,
        AllowExistingDeliverableRef = r.AllowExistingDeliverableRef,
        ReviewerRole = r.ReviewerRole.ToString(),
        EvaluatorRole = r.EvaluatorRole.ToString(),
        AssessmentScope = r.AssessmentScope,
        OpeningDateUtc = r.OpeningDateUtc,
        DeadlineUtc = r.DeadlineUtc,
        AllowResubmission = r.AllowResubmission,
        AllowAlternativeSubmission = r.AllowAlternativeSubmission,
        AllowExemption = r.AllowExemption
    };

    private static RequirementSubmissionDto MapSubmissionDto(RequirementSubmission s) => new()
    {
        Id = s.Id,
        RequirementId = s.RequirementId,
        ArtifactSelectionId = s.ArtifactSelectionId,
        CurrentVersionNumber = s.CurrentVersionNumber,
        Status = s.Status.ToString(),
        AwardedMarks = s.AwardedMarks,
        SubmittedByName = s.SubmittedByUser?.FullName ?? "Student",
        SubmittedAtUtc = s.SubmittedAtUtc,
        ReviewedByName = s.ReviewedByUser?.FullName,
        ReviewedByRole = s.ReviewedByRole,
        ReviewedAtUtc = s.ReviewedAtUtc,
        ReviewerRemarks = s.ReviewerRemarks,
        Versions = s.Versions.Where(v => !v.IsDeleted).OrderByDescending(v => v.VersionNumber).Select(v => new RequirementSubmissionVersionDto
        {
            Id = v.Id,
            VersionNumber = v.VersionNumber,
            SubmissionKind = v.SubmissionKind,
            FileName = v.FileName,
            FileSizeBytes = v.FileSizeBytes,
            ExternalUrl = v.ExternalUrl,
            TextContent = v.TextContent,
            ReferencedDeliverableId = v.ReferencedDeliverableId,
            SubmittedByName = v.SubmittedByUser?.FullName ?? "Student",
            SubmittedAtUtc = v.SubmittedAtUtc,
            Notes = v.Notes
        }).ToList()
    };
}
