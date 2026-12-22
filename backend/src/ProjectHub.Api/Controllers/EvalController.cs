using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectHub.Api.Services;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;

namespace ProjectHub.Api.Controllers;

[ApiController]
[Route("api/eval")]
[Authorize]
public class EvalController : ControllerBase
{
    private readonly ProjectHubDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IFileStorageService _fileStorage;

    public EvalController(
        ProjectHubDbContext context,
        ITenantContext tenantContext,
        IFileStorageService fileStorage)
    {
        _context = context;
        _tenantContext = tenantContext;
        _fileStorage = fileStorage;
    }

    #region DTOs

    public sealed class EvalPlanDto
    {
        public Guid Id { get; set; }
        public Guid AcademicTrackId { get; set; }
        public string Title { get; set; } = string.Empty;
        public decimal TotalMaxMarks { get; set; }
        public EvalPlanStatus Status { get; set; }
        public DateTime? PublishedAtUtc { get; set; }
        public DateTime UpdatedAtUtc { get; set; }
        public List<EvalStageDto> Stages { get; set; } = new();
    }

    public sealed class EvalSubmissionSlotDto
    {
        public Guid Id { get; set; }
        public string Label { get; set; } = string.Empty;
        public EvalSubmissionType SlotType { get; set; } = EvalSubmissionType.File;
        public int OrderIndex { get; set; }
    }

    public sealed class EvalStageDto
    {
        public Guid Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public int OrderIndex { get; set; }
        public decimal MaxMarks { get; set; }
        public EvalMarkedBy MarkedBy { get; set; }
        public DateTime StartDateUtc { get; set; }
        public DateTime DueDateUtc { get; set; }
        public string? Instructions { get; set; }
        public List<EvalItemDto> Items { get; set; } = new();
        public List<EvalSubmissionSlotDto> SubmissionSlots { get; set; } = new();
    }

    public sealed class EvalItemDto
    {
        public Guid Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public int OrderIndex { get; set; }
        public decimal MaxMarks { get; set; }
        public EvalScope Scope { get; set; }
    }

    public sealed class SaveEvalPlanRequest
    {
        public string Title { get; set; } = string.Empty;
        public decimal TotalMaxMarks { get; set; } = 100;
        public List<SaveEvalStageRequest> Stages { get; set; } = new();
    }

    public sealed class SaveEvalSubmissionSlotRequest
    {
        public Guid? Id { get; set; }
        public string Label { get; set; } = string.Empty;
        public EvalSubmissionType SlotType { get; set; } = EvalSubmissionType.File;
        public int OrderIndex { get; set; }
    }

    public sealed class SaveEvalStageRequest
    {
        public Guid? Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public int OrderIndex { get; set; }
        public EvalMarkedBy MarkedBy { get; set; } = EvalMarkedBy.Any;
        public DateTime StartDateUtc { get; set; }
        public DateTime DueDateUtc { get; set; }
        public string? Instructions { get; set; }
        public List<SaveEvalItemRequest> Items { get; set; } = new();
        public List<SaveEvalSubmissionSlotRequest> SubmissionSlots { get; set; } = new();
    }

    public sealed class SaveEvalItemRequest
    {
        public Guid? Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public int OrderIndex { get; set; }
        public decimal MaxMarks { get; set; }
        public EvalScope Scope { get; set; } = EvalScope.Team;
    }

    public sealed class ApplyTemplateRequest
    {
        public string TemplateKey { get; set; } = "minor-100";
    }

    public sealed class MarkingTeamSummaryDto
    {
        public Guid TeamId { get; set; }
        public string TeamCode { get; set; } = string.Empty;
        public string TeamName { get; set; } = string.Empty;
        public string ProjectTitle { get; set; } = string.Empty;
        public string? GuideName { get; set; }
        public int MemberCount { get; set; }
        public decimal EarnedMarks { get; set; }
        public decimal TotalMaxMarks { get; set; }
        public int LockedStagesCount { get; set; }
        public int TotalStagesCount { get; set; }
        public int PendingSubmissionsCount { get; set; }
    }

    public sealed class TeamMemberBriefDto
    {
        public Guid UserId { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string? EnrollmentCode { get; set; }
        public bool IsLead { get; set; }
    }

    public sealed class EvalSubmissionDto
    {
        public Guid Id { get; set; }
        public Guid StageId { get; set; }
        public Guid? SubmissionSlotId { get; set; }
        public string? FileName { get; set; }
        public long? FileSizeBytes { get; set; }
        public string? ExternalUrl { get; set; }
        public string? StudentNote { get; set; }
        public EvalSubmissionStatus Status { get; set; }
        public string? ReviewFeedback { get; set; }
        public string? ReviewedByName { get; set; }
        public DateTime? ReviewedAtUtc { get; set; }
        public string? SubmittedByName { get; set; }
        public DateTime SubmittedAtUtc { get; set; }
    }

    public sealed class EvalScoreEntryDto
    {
        public Guid ItemId { get; set; }
        public Guid? StudentId { get; set; }
        public decimal? Marks { get; set; }
        public bool IsAbsent { get; set; }
        public string? Remarks { get; set; }
        public EvalScoreStatus Status { get; set; }
        public string? UpdatedByName { get; set; }
        public DateTime? UpdatedAtUtc { get; set; }
    }

    public sealed class MarkingStageViewDto
    {
        public EvalStageDto Stage { get; set; } = null!;
        public List<EvalSubmissionDto> Submissions { get; set; } = new();
        public List<EvalScoreEntryDto> Scores { get; set; } = new();
        public EvalScoreStatus StageStatus { get; set; }
        public bool CanCurrentUserMark { get; set; }
        public bool CanCurrentUserLock { get; set; }
        public bool CanCurrentUserUnlock { get; set; }
        public bool CanCurrentUserReviewSubmission { get; set; }
        public string? LastUpdatedByName { get; set; }
        public DateTime? LastUpdatedAtUtc { get; set; }
        public string? StageRemarks { get; set; }
        public decimal TeamEarnedMarks { get; set; }
        public bool AreMarksVisibleToStudent { get; set; }
        public string WindowStatus { get; set; } = "Open";
    }

    public sealed class TeamMarkingWorkspaceDto
    {
        public Guid TeamId { get; set; }
        public string TeamCode { get; set; } = string.Empty;
        public string TeamName { get; set; } = string.Empty;
        public string ProjectTitle { get; set; } = string.Empty;
        public string? GuideName { get; set; }
        public Guid TrackId { get; set; }
        public string TrackName { get; set; } = string.Empty;
        public EvalPlanDto? Plan { get; set; }
        public List<TeamMemberBriefDto> Members { get; set; } = new();
        public List<MarkingStageViewDto> Stages { get; set; } = new();
        public bool IsStudentView { get; set; }
        public decimal TotalEarnedMarks { get; set; }
        public decimal TotalMaxMarks { get; set; }
    }

    public sealed class SaveStageScoreItem
    {
        public Guid ItemId { get; set; }
        public Guid? StudentId { get; set; }
        public decimal? Marks { get; set; }
        public bool IsAbsent { get; set; }
    }

    public sealed class SaveStageScoresRequest
    {
        public bool Submit { get; set; }
        public string? Remarks { get; set; }
        public List<SaveStageScoreItem> Entries { get; set; } = new();
    }

    public sealed class UnlockStageRequest
    {
        public string Reason { get; set; } = string.Empty;
    }

    public sealed class ReviewSubmissionRequest
    {
        public EvalSubmissionStatus Decision { get; set; }
        public string? Feedback { get; set; }
    }

    public sealed class StudentResultRowDto
    {
        public Guid StudentId { get; set; }
        public string StudentName { get; set; } = string.Empty;
        public string? EnrollmentCode { get; set; }
        public Guid TeamId { get; set; }
        public string TeamCode { get; set; } = string.Empty;
        public string ProjectTitle { get; set; } = string.Empty;
        public string? GuideName { get; set; }
        public Dictionary<string, decimal?> StageMarks { get; set; } = new();
        public Dictionary<string, string> StageStatuses { get; set; } = new();
        public decimal TotalEarned { get; set; }
        public decimal TotalMax { get; set; }
        public bool AllStagesLocked { get; set; }
    }

    public sealed class TrackResultsDto
    {
        public Guid TrackId { get; set; }
        public string TrackName { get; set; } = string.Empty;
        public bool HasPublishedPlan { get; set; }
        public decimal TotalMaxMarks { get; set; }
        public List<EvalStageDto> Stages { get; set; } = new();
        public List<StudentResultRowDto> Rows { get; set; } = new();
    }

    #endregion

    #region Helpers

    private (Guid? CollegeId, Guid? UserId, UserRole Role) GetCaller()
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value;
        Guid.TryParse(userIdStr, out var userId);
        return (_tenantContext.CollegeId, userId == Guid.Empty ? null : userId, _tenantContext.Role);
    }

    private async Task<string> GetUserNameAsync(Guid userId, CancellationToken ct) =>
        await _context.Users.AsNoTracking().Where(u => u.Id == userId).Select(u => u.FullName).FirstOrDefaultAsync(ct) ?? "Faculty";

    private async Task<bool> CanManageTrackAsync(Guid collegeId, AcademicTrack track, Guid callerId, CancellationToken ct)
    {
        var caller = await _context.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == callerId && u.CollegeId == collegeId && !u.IsDeleted && u.IsActive, ct);
        if (caller == null) return false;
        if (caller.Role == UserRole.HOD)
            return track.DepartmentId == null || caller.DepartmentId == track.DepartmentId;
        if (caller.Role == UserRole.Faculty && (caller.IsProjectCoordinator || _tenantContext.IsProjectCoordinator))
            return track.CoordinatorUserId == callerId && (track.DepartmentId == null || caller.DepartmentId == track.DepartmentId);
        return false;
    }

    private async Task<bool> IsHodForTrackAsync(Guid collegeId, AcademicTrack track, Guid callerId, CancellationToken ct)
    {
        var caller = await _context.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == callerId && u.CollegeId == collegeId && !u.IsDeleted && u.IsActive, ct);
        return caller != null && caller.Role == UserRole.HOD && (track.DepartmentId == null || caller.DepartmentId == track.DepartmentId);
    }

    private static string GetWindowStatus(DateTime startUtc, DateTime dueUtc, DateTime nowUtc)
    {
        if (nowUtc < startUtc) return "Upcoming";
        if (nowUtc > dueUtc) return "Closed";
        return "Open";
    }

    private static EvalStageDto MapStage(EvalStage s) => new()
    {
        Id = s.Id,
        Title = s.Title,
        OrderIndex = s.OrderIndex,
        MaxMarks = s.MaxMarks,
        MarkedBy = s.MarkedBy,
        StartDateUtc = s.StartDateUtc,
        DueDateUtc = s.DueDateUtc,
        Instructions = s.Instructions,
        Items = s.Items
            .Where(i => !i.IsDeleted)
            .OrderBy(i => i.OrderIndex)
            .Select(i => new EvalItemDto
            {
                Id = i.Id,
                Title = i.Title,
                OrderIndex = i.OrderIndex,
                MaxMarks = i.MaxMarks,
                Scope = i.Scope
            })
            .ToList(),
        SubmissionSlots = s.SubmissionSlots
            .Where(sl => !sl.IsDeleted)
            .OrderBy(sl => sl.OrderIndex)
            .Select(sl => new EvalSubmissionSlotDto
            {
                Id = sl.Id,
                Label = sl.Label,
                SlotType = sl.SlotType,
                OrderIndex = sl.OrderIndex
            })
            .ToList()
    };

    private static EvalPlanDto MapPlan(EvalPlan plan) => new()
    {
        Id = plan.Id,
        AcademicTrackId = plan.AcademicTrackId,
        Title = plan.Title,
        TotalMaxMarks = plan.TotalMaxMarks,
        Status = plan.Status,
        PublishedAtUtc = plan.PublishedAtUtc,
        UpdatedAtUtc = plan.UpdatedAtUtc,
        Stages = plan.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex).Select(MapStage).ToList()
    };

    private static bool IsStudentAbsentInStage(IReadOnlyList<EvalScore> stageScores, Guid studentId) =>
        stageScores.Any(s => s.StudentId == studentId && s.IsAbsent);

    private static bool IsSafeHttpUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
        !string.IsNullOrWhiteSpace(uri.Host) &&
        (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

    private static decimal ComputeStageTotalForStudent(EvalStage stage, IReadOnlyList<EvalScore> stageScores, Guid studentId)
    {
        if (IsStudentAbsentInStage(stageScores, studentId))
            return 0m;

        decimal total = 0m;
        foreach (var item in stage.Items.Where(i => !i.IsDeleted))
        {
            var match = item.Scope == EvalScope.Team
                ? stageScores.FirstOrDefault(s => s.ItemId == item.Id && s.StudentId == null)
                : stageScores.FirstOrDefault(s => s.ItemId == item.Id && s.StudentId == studentId);
            if (match != null && !match.IsAbsent)
                total += match.Marks ?? 0m;
        }
        return total;
    }

    private static bool IsStageFullyScored(EvalStage stage, IReadOnlyList<EvalScore> stageScores, IReadOnlyList<Guid> memberIds)
    {
        var activeItems = stage.Items.Where(i => !i.IsDeleted).ToList();
        if (activeItems.Count == 0) return false;

        foreach (var item in activeItems)
        {
            if (item.Scope == EvalScope.Team)
            {
                var sc = stageScores.FirstOrDefault(s => s.ItemId == item.Id && s.StudentId == null);
                if (sc == null || (!sc.IsAbsent && !sc.Marks.HasValue)) return false;
            }
            else
            {
                if (memberIds.Count == 0) return false;
                foreach (var memberId in memberIds)
                {
                    var sc = stageScores.FirstOrDefault(s => s.ItemId == item.Id && s.StudentId == memberId);
                    if (sc == null || (!sc.IsAbsent && !sc.Marks.HasValue)) return false;
                }
            }
        }
        return true;
    }

    private static decimal ComputeStageTotalForTeamOverview(EvalStage stage, IReadOnlyList<EvalScore> stageScores, IReadOnlyList<Guid> memberIds)
    {
        if (memberIds.Count == 0) return 0m;
        return Math.Round(memberIds.Average(id => ComputeStageTotalForStudent(stage, stageScores, id)), 2);
    }

    private static EvalSubmissionDto MapSubmission(EvalSubmission sub) => new()
    {
        Id = sub.Id,
        StageId = sub.StageId,
        SubmissionSlotId = sub.SubmissionSlotId,
        FileName = sub.FileName,
        FileSizeBytes = sub.FileSizeBytes,
        ExternalUrl = sub.ExternalUrl,
        StudentNote = sub.StudentNote,
        Status = sub.Status,
        ReviewFeedback = sub.ReviewFeedback,
        ReviewedByName = sub.ReviewedByName,
        ReviewedAtUtc = sub.ReviewedAtUtc,
        SubmittedByName = sub.SubmittedByName,
        SubmittedAtUtc = sub.SubmittedAtUtc
    };

    #endregion

    #region 1. Plan Endpoints (HOD & Coordinator)

    [HttpGet("plans/track/{trackId:guid}")]
    public async Task<IActionResult> GetPlanByTrack(Guid trackId, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var plan = await _context.EvalPlans
            .AsSplitQuery()
            .Include(p => p.Stages.Where(s => !s.IsDeleted))
                .ThenInclude(s => s.Items.Where(i => !i.IsDeleted))
            .Include(p => p.Stages.Where(s => !s.IsDeleted))
                .ThenInclude(s => s.SubmissionSlots.Where(sl => !sl.IsDeleted))
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId, ct);

        if (plan != null && plan.Status != EvalPlanStatus.Published)
        {
            var track = await _context.AcademicTracks.AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
            if (track == null || !await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct))
                return Ok(new { plan = (object?)null });
        }

        return Ok(new { plan = plan == null ? null : MapPlan(plan) });
    }

    [HttpPut("plans/track/{trackId:guid}")]
    public async Task<IActionResult> SavePlan(Guid trackId, [FromBody] SaveEvalPlanRequest request, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var track = await _context.AcademicTracks.FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct)) return Forbid();

        if (string.IsNullOrWhiteSpace(request.Title))
            return BadRequest(new { message = "Plan title is required." });
        if (request.TotalMaxMarks <= 0)
            return BadRequest(new { message = "Total max marks must be greater than zero." });

        var plan = await _context.EvalPlans
            .Include(p => p.Stages)
                .ThenInclude(s => s.Items)
            .Include(p => p.Stages)
                .ThenInclude(s => s.SubmissionSlots)
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId, ct);

        if (plan == null)
        {
            plan = new EvalPlan
            {
                CollegeId = collegeId.Value,
                AcademicTrackId = trackId,
                Title = request.Title.Trim(),
                TotalMaxMarks = request.TotalMaxMarks,
                Status = EvalPlanStatus.Draft,
                CreatedByUserId = userId.Value
            };
            _context.EvalPlans.Add(plan);
        }

        // Check which stages have locked scores (only locked stages protect their items from structural/maxMarks changes)
        var existingStageIds = plan.Stages.Where(s => !s.IsDeleted).Select(s => s.Id).ToList();
        var lockedStageIds = existingStageIds.Count > 0
            ? (await _context.EvalScores.AsNoTracking()
                .Where(sc => sc.CollegeId == collegeId && existingStageIds.Contains(sc.StageId) && sc.Status == EvalScoreStatus.Locked)
                .Select(sc => sc.StageId)
                .Distinct()
                .ToListAsync(ct)).ToHashSet()
            : new HashSet<Guid>();

        plan.Title = request.Title.Trim();
        if (lockedStageIds.Count == 0 && plan.Status != EvalPlanStatus.Published)
        {
            plan.TotalMaxMarks = request.TotalMaxMarks;
        }
        else if (plan.Status == EvalPlanStatus.Published && Math.Abs(request.TotalMaxMarks - plan.TotalMaxMarks) > 0.001m)
        {
            return BadRequest(new { message = "Total max marks cannot be changed after a plan is published." });
        }
        plan.UpdatedAtUtc = DateTime.UtcNow;

        var incomingStageIds = request.Stages.Where(s => s.Id.HasValue).Select(s => s.Id!.Value).ToHashSet();
        var stagesToRemove = plan.Stages.Where(s => !s.IsDeleted && !incomingStageIds.Contains(s.Id)).ToList();
        if (stagesToRemove.Count > 0)
        {
            var removeIds = stagesToRemove.Select(s => s.Id).ToList();
            var stagesWithSubs = (await _context.EvalSubmissions.AsNoTracking()
                .Where(sub => sub.CollegeId == collegeId && removeIds.Contains(sub.StageId) && !sub.IsDeleted)
                .Select(sub => sub.StageId)
                .Distinct()
                .ToListAsync(ct)).ToHashSet();
            var stagesWithScores = (await _context.EvalScores.AsNoTracking()
                .Where(sc => sc.CollegeId == collegeId && removeIds.Contains(sc.StageId))
                .Select(sc => sc.StageId)
                .Distinct()
                .ToListAsync(ct)).ToHashSet();

            foreach (var oldStage in stagesToRemove)
            {
                if (lockedStageIds.Contains(oldStage.Id))
                    return BadRequest(new { message = $"Stage '{oldStage.Title}' has locked marks and cannot be deleted." });
                if (stagesWithSubs.Contains(oldStage.Id) || stagesWithScores.Contains(oldStage.Id))
                    return BadRequest(new { message = $"Stage '{oldStage.Title}' already has student submissions or entered marks and cannot be deleted." });
                oldStage.IsDeleted = true;
                oldStage.DeletedAtUtc = DateTime.UtcNow;
            }
        }

        for (var i = 0; i < request.Stages.Count; i++)
        {
            var sr = request.Stages[i];
            if (string.IsNullOrWhiteSpace(sr.Title))
                return BadRequest(new { message = $"Stage #{i + 1} title is required." });
            if (sr.StartDateUtc == default || sr.DueDateUtc == default)
                return BadRequest(new { message = $"Start and end dates are required for stage '{sr.Title}'." });
            if (sr.StartDateUtc > sr.DueDateUtc)
                return BadRequest(new { message = $"Start date cannot be after end date for stage '{sr.Title}'." });
            if (sr.Items == null || sr.Items.Count == 0)
                return BadRequest(new { message = $"Stage '{sr.Title}' must have at least one marking item." });

            var stage = sr.Id.HasValue
                ? plan.Stages.FirstOrDefault(s => !s.IsDeleted && s.Id == sr.Id.Value)
                : null;

            if (stage == null)
            {
                stage = new EvalStage
                {
                    CollegeId = collegeId.Value,
                    PlanId = plan.Id,
                    CreatedByUserId = userId.Value
                };
                _context.EvalStages.Add(stage);
                plan.Stages.Add(stage);
            }

            // Always editable metadata: Title, MarkedBy, Dates, Instructions, Order, SubmissionSlots
            stage.Title = sr.Title.Trim();
            stage.OrderIndex = i;
            stage.MarkedBy = sr.MarkedBy;
            stage.StartDateUtc = DateTime.SpecifyKind(sr.StartDateUtc, DateTimeKind.Utc);
            stage.DueDateUtc = DateTime.SpecifyKind(sr.DueDateUtc, DateTimeKind.Utc);
            stage.Instructions = sr.Instructions?.Trim();
            stage.UpdatedAtUtc = DateTime.UtcNow;

            // Sync SubmissionSlots (ALWAYS editable — 0 slots means no student submission needed)
            var incomingSlotIds = sr.SubmissionSlots.Where(sl => sl.Id.HasValue).Select(sl => sl.Id!.Value).ToHashSet();
            foreach (var oldSlot in stage.SubmissionSlots.Where(sl => !sl.IsDeleted && !incomingSlotIds.Contains(sl.Id)))
            {
                oldSlot.IsDeleted = true;
                oldSlot.DeletedAtUtc = DateTime.UtcNow;
            }
            for (var k = 0; k < sr.SubmissionSlots.Count; k++)
            {
                var slr = sr.SubmissionSlots[k];
                if (string.IsNullOrWhiteSpace(slr.Label))
                    return BadRequest(new { message = $"Submission #{k + 1} label in '{stage.Title}' is required." });

                var slot = slr.Id.HasValue
                    ? stage.SubmissionSlots.FirstOrDefault(sl => !sl.IsDeleted && sl.Id == slr.Id.Value)
                    : null;
                if (slot == null)
                {
                    slot = new EvalSubmissionSlot
                    {
                        CollegeId = collegeId.Value,
                        StageId = stage.Id,
                        CreatedByUserId = userId.Value
                    };
                    _context.EvalSubmissionSlots.Add(slot);
                    stage.SubmissionSlots.Add(slot);
                }
                slot.Label = slr.Label.Trim();
                slot.SlotType = slr.SlotType;
                slot.OrderIndex = k;
                slot.UpdatedAtUtc = DateTime.UtcNow;
            }

            // Sync Items (editable unless this stage has Locked scores)
            if (!lockedStageIds.Contains(stage.Id))
            {
                var incomingItemIds = sr.Items.Where(it => it.Id.HasValue).Select(it => it.Id!.Value).ToHashSet();
                foreach (var oldItem in stage.Items.Where(it => !it.IsDeleted && !incomingItemIds.Contains(it.Id)))
                {
                    oldItem.IsDeleted = true;
                    oldItem.DeletedAtUtc = DateTime.UtcNow;
                }

                decimal stageSum = 0m;
                for (var j = 0; j < sr.Items.Count; j++)
                {
                    var ir = sr.Items[j];
                    if (string.IsNullOrWhiteSpace(ir.Title))
                        return BadRequest(new { message = $"Item #{j + 1} title in '{stage.Title}' is required." });
                    if (ir.MaxMarks <= 0)
                        return BadRequest(new { message = $"Item marks must be greater than zero in '{stage.Title}'." });

                    var item = ir.Id.HasValue
                        ? stage.Items.FirstOrDefault(it => !it.IsDeleted && it.Id == ir.Id.Value)
                        : null;

                    if (item == null)
                    {
                        item = new EvalItem
                        {
                            CollegeId = collegeId.Value,
                            StageId = stage.Id,
                            CreatedByUserId = userId.Value
                        };
                        _context.EvalItems.Add(item);
                        stage.Items.Add(item);
                    }

                    item.Title = ir.Title.Trim();
                    item.OrderIndex = j;
                    item.MaxMarks = ir.MaxMarks;
                    item.Scope = ir.Scope;
                    item.UpdatedAtUtc = DateTime.UtcNow;
                    stageSum += ir.MaxMarks;
                }

                stage.MaxMarks = stageSum;
            }
        }

        if (plan.Status == EvalPlanStatus.Published)
        {
            var publishedSum = plan.Stages.Where(s => !s.IsDeleted).Sum(s => s.MaxMarks);
            if (Math.Abs(publishedSum - plan.TotalMaxMarks) > 0.001m)
                return BadRequest(new { message = $"Published plan stage totals ({publishedSum:0.##}) must equal total max marks ({plan.TotalMaxMarks:0.##})." });
        }

        await _context.SaveChangesAsync(ct);
        return Ok(new { plan = MapPlan(plan) });
    }

    [HttpPost("plans/track/{trackId:guid}/apply-template")]
    public async Task<IActionResult> ApplyTemplate(Guid trackId, [FromBody] ApplyTemplateRequest request, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var track = await _context.AcademicTracks.FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct)) return Forbid();

        var existing = await _context.EvalPlans
            .Include(p => p.Stages).ThenInclude(s => s.Items)
            .Include(p => p.Stages).ThenInclude(s => s.SubmissionSlots)
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId, ct);

        if (existing != null && existing.Status == EvalPlanStatus.Published)
            return BadRequest(new { message = "Cannot replace an already published plan with a template." });

        if (existing == null)
        {
            existing = new EvalPlan
            {
                CollegeId = collegeId.Value,
                AcademicTrackId = trackId,
                Title = $"{track.Name} Evaluation Plan",
                TotalMaxMarks = 100,
                Status = EvalPlanStatus.Draft,
                CreatedByUserId = userId.Value
            };
            _context.EvalPlans.Add(existing);
        }
        else
        {
            foreach (var oldStage in existing.Stages.Where(s => !s.IsDeleted))
            {
                oldStage.IsDeleted = true;
                oldStage.DeletedAtUtc = DateTime.UtcNow;
                foreach (var oldItem in oldStage.Items.Where(i => !i.IsDeleted))
                {
                    oldItem.IsDeleted = true;
                    oldItem.DeletedAtUtc = DateTime.UtcNow;
                }
                foreach (var oldSlot in oldStage.SubmissionSlots.Where(sl => !sl.IsDeleted))
                {
                    oldSlot.IsDeleted = true;
                    oldSlot.DeletedAtUtc = DateTime.UtcNow;
                }
            }
            existing.TotalMaxMarks = 100;
            existing.Title = $"{track.Name} Evaluation Plan";
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }

        var newStages = new List<EvalStage>();
        var today = DateTime.UtcNow.Date;
        var key = (request.TemplateKey ?? "minor-100").Trim().ToLowerInvariant();
        if (key == "major-100")
        {
            var s1 = NewStage(collegeId.Value, existing.Id, "Synopsis & Literature Review", 0, 10, EvalMarkedBy.Guide, today, today.AddDays(14), "Upload synopsis PDF and problem statement.", userId.Value);
            s1.Items.Add(NewItem(collegeId.Value, s1.Id, "Problem Definition & Literature Survey", 0, 10, EvalScope.Team, userId.Value));
            s1.SubmissionSlots.Add(NewSlot(collegeId.Value, s1.Id, "Synopsis Document (PDF)", EvalSubmissionType.File, 0, userId.Value));

            var s2 = NewStage(collegeId.Value, existing.Id, "Design & Architecture Review", 1, 20, EvalMarkedBy.Guide, today.AddDays(15), today.AddDays(35), "System architecture, ER/DFD & tech stack.", userId.Value);
            s2.Items.Add(NewItem(collegeId.Value, s2.Id, "Architecture & Design Diagrams", 0, 12, EvalScope.Team, userId.Value));
            s2.Items.Add(NewItem(collegeId.Value, s2.Id, "Tech Stack Justification", 1, 8, EvalScope.Team, userId.Value));
            s2.SubmissionSlots.Add(NewSlot(collegeId.Value, s2.Id, "Design Presentation (PPT)", EvalSubmissionType.File, 0, userId.Value));

            var s3 = NewStage(collegeId.Value, existing.Id, "Mid-Sem Prototype", 2, 25, EvalMarkedBy.Any, today.AddDays(36), today.AddDays(60), "Working prototype demo and GitHub link.", userId.Value);
            s3.Items.Add(NewItem(collegeId.Value, s3.Id, "Working Prototype & Demo", 0, 15, EvalScope.Team, userId.Value));
            s3.Items.Add(NewItem(collegeId.Value, s3.Id, "Individual Q&A", 1, 10, EvalScope.Individual, userId.Value));
            s3.SubmissionSlots.Add(NewSlot(collegeId.Value, s3.Id, "Mid-Sem Presentation (PPT)", EvalSubmissionType.File, 0, userId.Value));
            s3.SubmissionSlots.Add(NewSlot(collegeId.Value, s3.Id, "GitHub Repository URL", EvalSubmissionType.Url, 1, userId.Value));

            var s4 = NewStage(collegeId.Value, existing.Id, "Continuous Progress", 3, 10, EvalMarkedBy.Guide, today.AddDays(61), today.AddDays(80), "Marks based on regular weekly progress (no upload needed).", userId.Value);
            s4.Items.Add(NewItem(collegeId.Value, s4.Id, "Consistent Weekly Progress", 0, 10, EvalScope.Individual, userId.Value));

            var s5 = NewStage(collegeId.Value, existing.Id, "Final Thesis & Viva", 4, 35, EvalMarkedBy.HodOrCoordinator, today.AddDays(81), today.AddDays(105), "Final thesis PDF, presentation PPT, code repo & viva.", userId.Value);
            s5.Items.Add(NewItem(collegeId.Value, s5.Id, "Demo & Code Quality", 0, 10, EvalScope.Team, userId.Value));
            s5.Items.Add(NewItem(collegeId.Value, s5.Id, "Thesis Report", 1, 10, EvalScope.Team, userId.Value));
            s5.Items.Add(NewItem(collegeId.Value, s5.Id, "Final Individual Viva", 2, 15, EvalScope.Individual, userId.Value));
            s5.SubmissionSlots.Add(NewSlot(collegeId.Value, s5.Id, "Final Thesis Report (PDF)", EvalSubmissionType.File, 0, userId.Value));
            s5.SubmissionSlots.Add(NewSlot(collegeId.Value, s5.Id, "Final Presentation (PPT)", EvalSubmissionType.File, 1, userId.Value));
            s5.SubmissionSlots.Add(NewSlot(collegeId.Value, s5.Id, "Source Code Repository URL", EvalSubmissionType.Url, 2, userId.Value));

            newStages.AddRange(new[] { s1, s2, s3, s4, s5 });
        }
        else
        {
            var s1 = NewStage(collegeId.Value, existing.Id, "Synopsis & Proposal", 0, 15, EvalMarkedBy.Guide, today, today.AddDays(14), "Problem statement, objectives & scope.", userId.Value);
            s1.Items.Add(NewItem(collegeId.Value, s1.Id, "Problem Definition", 0, 8, EvalScope.Team, userId.Value));
            s1.Items.Add(NewItem(collegeId.Value, s1.Id, "Objectives & Scope", 1, 7, EvalScope.Team, userId.Value));
            s1.SubmissionSlots.Add(NewSlot(collegeId.Value, s1.Id, "Synopsis Document (PDF)", EvalSubmissionType.File, 0, userId.Value));

            var s2 = NewStage(collegeId.Value, existing.Id, "Mid-Sem Review", 1, 35, EvalMarkedBy.Any, today.AddDays(15), today.AddDays(45), "Partial working build & presentation deck.", userId.Value);
            s2.Items.Add(NewItem(collegeId.Value, s2.Id, "Progress & Design", 0, 20, EvalScope.Team, userId.Value));
            s2.Items.Add(NewItem(collegeId.Value, s2.Id, "Individual Q&A", 1, 15, EvalScope.Individual, userId.Value));
            s2.SubmissionSlots.Add(NewSlot(collegeId.Value, s2.Id, "Mid-Sem Presentation (PPT)", EvalSubmissionType.File, 0, userId.Value));
            s2.SubmissionSlots.Add(NewSlot(collegeId.Value, s2.Id, "GitHub / Demo URL", EvalSubmissionType.Url, 1, userId.Value));

            var s3 = NewStage(collegeId.Value, existing.Id, "Final Demo & Viva", 2, 50, EvalMarkedBy.HodOrCoordinator, today.AddDays(46), today.AddDays(85), "Final working demo, report & viva.", userId.Value);
            s3.Items.Add(NewItem(collegeId.Value, s3.Id, "Working Prototype", 0, 20, EvalScope.Team, userId.Value));
            s3.Items.Add(NewItem(collegeId.Value, s3.Id, "Final Report", 1, 10, EvalScope.Team, userId.Value));
            s3.Items.Add(NewItem(collegeId.Value, s3.Id, "Individual Viva", 2, 20, EvalScope.Individual, userId.Value));
            s3.SubmissionSlots.Add(NewSlot(collegeId.Value, s3.Id, "Final Report (PDF)", EvalSubmissionType.File, 0, userId.Value));
            s3.SubmissionSlots.Add(NewSlot(collegeId.Value, s3.Id, "Final Presentation (PPT)", EvalSubmissionType.File, 1, userId.Value));
            s3.SubmissionSlots.Add(NewSlot(collegeId.Value, s3.Id, "GitHub Repository URL", EvalSubmissionType.Url, 2, userId.Value));

            newStages.AddRange(new[] { s1, s2, s3 });
        }

        foreach (var ns in newStages)
        {
            _context.EvalStages.Add(ns);
            foreach (var ni in ns.Items) _context.EvalItems.Add(ni);
            foreach (var nsl in ns.SubmissionSlots) _context.EvalSubmissionSlots.Add(nsl);
            existing.Stages.Add(ns);
        }

        await _context.SaveChangesAsync(ct);
        return Ok(new { plan = MapPlan(existing) });
    }

    private static EvalStage NewStage(
        Guid collegeId, Guid planId, string title, int order, decimal maxMarks,
        EvalMarkedBy markedBy, DateTime startDateUtc, DateTime dueDateUtc, string instructions, Guid creatorId) => new()
    {
        CollegeId = collegeId,
        PlanId = planId,
        Title = title,
        OrderIndex = order,
        MaxMarks = maxMarks,
        MarkedBy = markedBy,
        StartDateUtc = DateTime.SpecifyKind(startDateUtc, DateTimeKind.Utc),
        DueDateUtc = DateTime.SpecifyKind(dueDateUtc.Date.AddHours(23).AddMinutes(59), DateTimeKind.Utc),
        Instructions = instructions,
        CreatedByUserId = creatorId
    };

    private static EvalItem NewItem(
        Guid collegeId, Guid stageId, string title, int order, decimal maxMarks, EvalScope scope, Guid creatorId) => new()
    {
        CollegeId = collegeId,
        StageId = stageId,
        Title = title,
        OrderIndex = order,
        MaxMarks = maxMarks,
        Scope = scope,
        CreatedByUserId = creatorId
    };

    private static EvalSubmissionSlot NewSlot(
        Guid collegeId, Guid stageId, string label, EvalSubmissionType type, int order, Guid creatorId) => new()
    {
        CollegeId = collegeId,
        StageId = stageId,
        Label = label,
        SlotType = type,
        OrderIndex = order,
        CreatedByUserId = creatorId
    };

    [HttpPost("plans/track/{trackId:guid}/publish")]
    public async Task<IActionResult> PublishPlan(Guid trackId, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var track = await _context.AcademicTracks.FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });
        if (!await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct)) return Forbid();

        var plan = await _context.EvalPlans
            .Include(p => p.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.Items.Where(i => !i.IsDeleted))
            .Include(p => p.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.SubmissionSlots.Where(sl => !sl.IsDeleted))
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId, ct);

        if (plan == null) return BadRequest(new { message = "Create a plan before publishing." });

        var activeStages = plan.Stages.Where(s => !s.IsDeleted).ToList();
        if (activeStages.Count == 0)
            return BadRequest(new { message = "Add at least one stage before publishing." });

        foreach (var stage in activeStages)
        {
            if (string.IsNullOrWhiteSpace(stage.Title))
                return BadRequest(new { message = "Every stage must have a title." });
            if (stage.StartDateUtc == default || stage.DueDateUtc == default)
                return BadRequest(new { message = $"Start and end dates are required for '{stage.Title}'." });
            if (stage.StartDateUtc > stage.DueDateUtc)
                return BadRequest(new { message = $"Start date cannot be after end date for '{stage.Title}'." });

            var activeItems = stage.Items.Where(i => !i.IsDeleted).ToList();
            if (activeItems.Count == 0)
                return BadRequest(new { message = $"Stage '{stage.Title}' must have at least one marking item." });
            if (activeItems.Any(i => string.IsNullOrWhiteSpace(i.Title) || i.MaxMarks <= 0))
                return BadRequest(new { message = $"Every item in '{stage.Title}' must have a title and marks > 0." });

            stage.MaxMarks = activeItems.Sum(i => i.MaxMarks);
        }

        var sumMarks = activeStages.Sum(s => s.MaxMarks);
        if (Math.Abs(sumMarks - plan.TotalMaxMarks) > 0.001m)
            return BadRequest(new { message = $"Stage marks sum ({sumMarks:0.##}) must equal total max marks ({plan.TotalMaxMarks:0.##})." });

        plan.Status = EvalPlanStatus.Published;
        plan.PublishedAtUtc = DateTime.UtcNow;
        plan.PublishedByUserId = userId.Value;
        plan.UpdatedAtUtc = DateTime.UtcNow;

        if (plan.Status == EvalPlanStatus.Published)
        {
            var publishedSum = plan.Stages.Where(s => !s.IsDeleted).Sum(s => s.MaxMarks);
            if (Math.Abs(publishedSum - plan.TotalMaxMarks) > 0.001m)
                return BadRequest(new { message = $"Published plan stage totals ({publishedSum:0.##}) must equal total max marks ({plan.TotalMaxMarks:0.##})." });
        }

        await _context.SaveChangesAsync(ct);
        return Ok(new { plan = MapPlan(plan) });
    }

    #endregion

    #region 2. Marking Endpoints

    [HttpGet("marking/track/{trackId:guid}/teams")]
    public async Task<IActionResult> GetTrackMarkingTeams(Guid trackId, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });

        var canManage = await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct);
        var query = _context.ProjectTeams.AsNoTracking()
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted);
        if (!canManage) query = query.Where(t => t.GuideUserId == userId.Value);

        var teams = await query
            .Include(t => t.GuideUser)
            .Include(t => t.Members.Where(m => !m.IsDeleted))
            .OrderBy(t => t.TeamCode)
            .ToListAsync(ct);

        var plan = await _context.EvalPlans.AsNoTracking()
            .Include(p => p.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.Items.Where(i => !i.IsDeleted))
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId, ct);

        var stages = plan?.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex).ToList() ?? new List<EvalStage>();
        var stageIds = stages.Select(s => s.Id).ToList();
        var teamIds = teams.Select(t => t.Id).ToList();

        var allScores = stageIds.Count > 0 && teamIds.Count > 0
            ? await _context.EvalScores.AsNoTracking()
                .Where(s => s.CollegeId == collegeId && stageIds.Contains(s.StageId) && teamIds.Contains(s.TeamId))
                .ToListAsync(ct)
            : new List<EvalScore>();

        var allSubs = stageIds.Count > 0 && teamIds.Count > 0
            ? await _context.EvalSubmissions.AsNoTracking()
                .Where(s => s.CollegeId == collegeId && stageIds.Contains(s.StageId) && teamIds.Contains(s.TeamId))
                .ToListAsync(ct)
            : new List<EvalSubmission>();

        var summaries = teams.Select(t =>
        {
            var memberIds = t.Members.Where(m => !m.IsDeleted).Select(m => m.UserId).ToList();
            var teamScores = allScores.Where(s => s.TeamId == t.Id).ToList();
            var teamSubs = allSubs.Where(s => s.TeamId == t.Id).ToList();

            decimal earned = 0m;
            int lockedCount = 0;
            foreach (var st in stages)
            {
                var stScores = teamScores.Where(s => s.StageId == st.Id).ToList();
                earned += ComputeStageTotalForTeamOverview(st, stScores, memberIds);
                if (IsStageFullyScored(st, stScores, memberIds) && stScores.All(s => s.Status == EvalScoreStatus.Locked))
                    lockedCount++;
            }

            return new MarkingTeamSummaryDto
            {
                TeamId = t.Id,
                TeamCode = t.TeamCode,
                TeamName = string.IsNullOrWhiteSpace(t.TeamName) ? t.TeamCode : t.TeamName,
                ProjectTitle = t.Title,
                GuideName = t.GuideUser?.FullName,
                MemberCount = memberIds.Count,
                EarnedMarks = Math.Round(earned, 2),
                TotalMaxMarks = plan?.TotalMaxMarks ?? 0,
                LockedStagesCount = lockedCount,
                TotalStagesCount = stages.Count,
                PendingSubmissionsCount = teamSubs.Count(s => s.Status == EvalSubmissionStatus.Pending)
            };
        }).ToList();

        return Ok(new { teams = summaries, hasPublishedPlan = plan?.Status == EvalPlanStatus.Published });
    }

    [HttpGet("marking/team/{teamId:guid}")]
    public async Task<IActionResult> GetTeamMarkingWorkspace(Guid teamId, CancellationToken ct)
    {
        var (collegeId, userId, role) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var team = await _context.ProjectTeams.AsNoTracking()
            .Include(t => t.GuideUser)
            .Include(t => t.Members.Where(m => !m.IsDeleted)).ThenInclude(m => m.User)
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });

        var isMember = team.Members.Any(m => !m.IsDeleted && m.UserId == userId.Value);
        var isGuide = team.GuideUserId == userId.Value;
        var canManage = await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct);
        var isHod = await IsHodForTrackAsync(collegeId.Value, track, userId.Value, ct);
        if (!isMember && !isGuide && !canManage) return Forbid();

        var isStudentView = role == UserRole.Student || (isMember && !isGuide && !canManage);

        var plan = await _context.EvalPlans.AsNoTracking()
            .AsSplitQuery()
            .Include(p => p.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.Items.Where(i => !i.IsDeleted))
            .Include(p => p.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.SubmissionSlots.Where(sl => !sl.IsDeleted))
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == track.Id, ct);

        var members = team.Members.Where(m => !m.IsDeleted)
            .OrderByDescending(m => m.IsTeamLead)
            .ThenBy(m => m.User?.FullName)
            .Select(m => new TeamMemberBriefDto
            {
                UserId = m.UserId,
                FullName = m.User?.FullName ?? "Student",
                EnrollmentCode = m.User?.EnrollmentOrEmployeeCode,
                IsLead = m.IsTeamLead
            })
            .ToList();

        if (plan == null || (isStudentView && plan.Status != EvalPlanStatus.Published))
        {
            return Ok(new TeamMarkingWorkspaceDto
            {
                TeamId = team.Id,
                TeamCode = team.TeamCode,
                TeamName = string.IsNullOrWhiteSpace(team.TeamName) ? team.TeamCode : team.TeamName,
                ProjectTitle = team.Title,
                GuideName = team.GuideUser?.FullName,
                TrackId = track.Id,
                TrackName = track.Name,
                Plan = null,
                Members = members,
                Stages = new(),
                IsStudentView = isStudentView,
                TotalEarnedMarks = 0,
                TotalMaxMarks = 0
            });
        }

        var activeStages = plan.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex).ToList();
        var stageIds = activeStages.Select(s => s.Id).ToList();

        var subs = await _context.EvalSubmissions.AsNoTracking()
            .Where(s => s.CollegeId == collegeId && s.TeamId == team.Id && stageIds.Contains(s.StageId))
            .ToListAsync(ct);

        var scores = await _context.EvalScores.AsNoTracking()
            .Where(s => s.CollegeId == collegeId && s.TeamId == team.Id && stageIds.Contains(s.StageId))
            .ToListAsync(ct);

        var now = DateTime.UtcNow;
        var memberIds = members.Select(m => m.UserId).ToList();
        decimal grandTotal = 0m;
        var stageViews = new List<MarkingStageViewDto>();

        foreach (var st in activeStages)
        {
            var stSubs = subs.Where(x => x.StageId == st.Id).Select(MapSubmission).ToList();
            var stScores = scores.Where(x => x.StageId == st.Id).ToList();
            var stageStatus = stScores.Count == 0
                ? EvalScoreStatus.Draft
                : stScores.All(s => s.Status == EvalScoreStatus.Locked)
                    ? EvalScoreStatus.Locked
                    : stScores.Any(s => s.Status == EvalScoreStatus.Submitted)
                        ? EvalScoreStatus.Submitted
                        : EvalScoreStatus.Draft;

            var visibleToStudent = stageStatus == EvalScoreStatus.Locked;
            var latestScore = stScores.OrderByDescending(s => s.UpdatedAtUtc).FirstOrDefault();

            var canMark = plan.Status == EvalPlanStatus.Published && stageStatus != EvalScoreStatus.Locked && !isStudentView &&
                          ((st.MarkedBy == EvalMarkedBy.Guide && (isGuide || canManage)) ||
                           (st.MarkedBy == EvalMarkedBy.HodOrCoordinator && canManage) ||
                           (st.MarkedBy == EvalMarkedBy.Any && (isGuide || canManage)));

            var filteredScores = isStudentView && !visibleToStudent
                ? new List<EvalScoreEntryDto>()
                : stScores
                    .Where(s => s.ItemId.HasValue && (!isStudentView || s.StudentId == null || s.StudentId == userId.Value))
                    .Select(s => new EvalScoreEntryDto
                    {
                        ItemId = s.ItemId!.Value,
                        StudentId = s.StudentId,
                        Marks = s.Marks,
                        IsAbsent = s.IsAbsent,
                        Remarks = s.Remarks,
                        Status = s.Status,
                        UpdatedByName = s.UpdatedByName,
                        UpdatedAtUtc = s.UpdatedAtUtc
                    })
                    .ToList();

            var earned = isStudentView
                ? (visibleToStudent ? ComputeStageTotalForStudent(st, stScores, userId.Value) : 0m)
                : ComputeStageTotalForTeamOverview(st, stScores, memberIds);

            if (!isStudentView || visibleToStudent) grandTotal += earned;

            stageViews.Add(new MarkingStageViewDto
            {
                Stage = MapStage(st),
                Submissions = stSubs,
                Scores = filteredScores,
                StageStatus = stageStatus,
                CanCurrentUserMark = canMark,
                CanCurrentUserLock = plan.Status == EvalPlanStatus.Published && canManage && stageStatus != EvalScoreStatus.Locked && stScores.Count > 0,
                CanCurrentUserUnlock = isHod && stageStatus == EvalScoreStatus.Locked,
                CanCurrentUserReviewSubmission = !isStudentView && (isGuide || canManage),
                LastUpdatedByName = latestScore?.UpdatedByName,
                LastUpdatedAtUtc = latestScore?.UpdatedAtUtc,
                StageRemarks = isStudentView && !visibleToStudent ? null : latestScore?.Remarks,
                TeamEarnedMarks = Math.Round(earned, 2),
                AreMarksVisibleToStudent = visibleToStudent,
                WindowStatus = GetWindowStatus(st.StartDateUtc, st.DueDateUtc, now)
            });
        }

        return Ok(new TeamMarkingWorkspaceDto
        {
            TeamId = team.Id,
            TeamCode = team.TeamCode,
            TeamName = string.IsNullOrWhiteSpace(team.TeamName) ? team.TeamCode : team.TeamName,
            ProjectTitle = team.Title,
            GuideName = team.GuideUser?.FullName,
            TrackId = track.Id,
            TrackName = track.Name,
            Plan = MapPlan(plan),
            Members = members,
            Stages = stageViews,
            IsStudentView = isStudentView,
            TotalEarnedMarks = Math.Round(grandTotal, 2),
            TotalMaxMarks = plan.TotalMaxMarks
        });
    }

    [HttpPut("marking/team/{teamId:guid}/stage/{stageId:guid}")]
    public async Task<IActionResult> SaveStageScores(Guid teamId, Guid stageId, [FromBody] SaveStageScoresRequest request, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var team = await _context.ProjectTeams.AsNoTracking()
            .Include(t => t.Members.Where(m => !m.IsDeleted))
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound(new { message = "Team not found." });

        var activeMemberIds = team.Members.Where(m => !m.IsDeleted).Select(m => m.UserId).ToHashSet();

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound(new { message = "Project window not found." });

        var stage = await _context.EvalStages
            .Include(s => s.Plan)
            .Include(s => s.Items.Where(i => !i.IsDeleted))
            .FirstOrDefaultAsync(s => s.Id == stageId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (stage == null || stage.Plan.AcademicTrackId != track.Id)
            return NotFound(new { message = "Evaluation stage not found." });

        if (stage.Plan.Status != EvalPlanStatus.Published)
            return BadRequest(new { message = "Publish the evaluation plan before entering marks." });

        var isGuide = team.GuideUserId == userId.Value;
        var canManage = await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct);
        var allowed = (stage.MarkedBy == EvalMarkedBy.Guide && (isGuide || canManage)) ||
                      (stage.MarkedBy == EvalMarkedBy.HodOrCoordinator && canManage) ||
                      (stage.MarkedBy == EvalMarkedBy.Any && (isGuide || canManage));
        if (!allowed) return Forbid();

        var existingScores = await _context.EvalScores
            .Where(s => s.CollegeId == collegeId && s.TeamId == teamId && s.StageId == stageId)
            .ToListAsync(ct);

        if (existingScores.Any(s => s.Status == EvalScoreStatus.Locked))
            return BadRequest(new { message = "This stage is locked. Request HOD unlock before editing marks." });

        var actorName = await GetUserNameAsync(userId.Value, ct);
        var targetStatus = request.Submit ? EvalScoreStatus.Submitted : EvalScoreStatus.Draft;
        var activeItems = stage.Items.Where(i => !i.IsDeleted).ToDictionary(i => i.Id);
        var now = DateTime.UtcNow;

        foreach (var entry in request.Entries)
        {
            if (!activeItems.TryGetValue(entry.ItemId, out var item))
                return BadRequest(new { message = "Invalid evaluation item." });
            if (item.Scope == EvalScope.Team && entry.StudentId.HasValue)
                return BadRequest(new { message = $"'{item.Title}' is a Team item and cannot have a student ID." });
            if (item.Scope == EvalScope.Individual && (!entry.StudentId.HasValue || !activeMemberIds.Contains(entry.StudentId.Value)))
                return BadRequest(new { message = $"'{item.Title}' requires a valid member of this team." });
            if (!entry.IsAbsent && entry.Marks.HasValue && (entry.Marks.Value < 0 || entry.Marks.Value > item.MaxMarks))
                return BadRequest(new { message = $"Marks for '{item.Title}' must be between 0 and {item.MaxMarks:0.##}." });

            var existing = existingScores.FirstOrDefault(s => s.ItemId == entry.ItemId && s.StudentId == entry.StudentId);
            var normalizedMarks = entry.IsAbsent ? null : entry.Marks;
            if (existing == null)
            {
                existing = new EvalScore
                {
                    CollegeId = collegeId.Value,
                    StageId = stageId,
                    ItemId = entry.ItemId,
                    TeamId = teamId,
                    StudentId = entry.StudentId,
                    CreatedByUserId = userId.Value
                };
                _context.EvalScores.Add(existing);
                existingScores.Add(existing);
                _context.EvalScoreAudits.Add(new EvalScoreAudit
                {
                    CollegeId = collegeId.Value,
                    StageId = stageId,
                    TeamId = teamId,
                    ItemId = entry.ItemId,
                    StudentId = entry.StudentId,
                    Action = request.Submit ? "Submit" : "SaveDraft",
                    OldMarks = null,
                    NewMarks = normalizedMarks,
                    Reason = entry.IsAbsent ? "Marked Absent" : request.Remarks?.Trim(),
                    ActorUserId = userId.Value,
                    ActorName = actorName,
                    OccurredAtUtc = now,
                    CreatedByUserId = userId.Value
                });
            }
            else if (existing.Marks != normalizedMarks || existing.IsAbsent != entry.IsAbsent)
            {
                _context.EvalScoreAudits.Add(new EvalScoreAudit
                {
                    CollegeId = collegeId.Value,
                    StageId = stageId,
                    TeamId = teamId,
                    ItemId = entry.ItemId,
                    StudentId = entry.StudentId,
                    Action = request.Submit ? "Submit" : "SaveDraft",
                    OldMarks = existing.Marks,
                    NewMarks = normalizedMarks,
                    Reason = entry.IsAbsent != existing.IsAbsent ? (entry.IsAbsent ? "Marked Absent" : "Cleared Absent") : request.Remarks?.Trim(),
                    ActorUserId = userId.Value,
                    ActorName = actorName,
                    OccurredAtUtc = now,
                    CreatedByUserId = userId.Value
                });
            }

            existing.Marks = normalizedMarks;
            existing.IsAbsent = entry.IsAbsent;
            existing.Remarks = request.Remarks?.Trim();
            existing.Status = targetStatus;
            existing.UpdatedByUserId = userId.Value;
            existing.UpdatedByName = actorName;
            existing.UpdatedAtUtc = now;
        }

        await _context.SaveChangesAsync(ct);
        return Ok(new { saved = true, status = targetStatus });
    }

    [HttpPost("marking/team/{teamId:guid}/stage/{stageId:guid}/lock")]
    public async Task<IActionResult> LockStageScores(Guid teamId, Guid stageId, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var team = await _context.ProjectTeams.AsNoTracking()
            .Include(t => t.Members.Where(m => !m.IsDeleted))
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound();

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound();
        if (!await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct)) return Forbid();

        var stage = await _context.EvalStages.AsNoTracking()
            .Include(s => s.Items.Where(i => !i.IsDeleted))
            .FirstOrDefaultAsync(s => s.Id == stageId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (stage == null) return NotFound(new { message = "Evaluation stage not found." });

        var scores = await _context.EvalScores
            .Where(s => s.CollegeId == collegeId && s.TeamId == teamId && s.StageId == stageId)
            .ToListAsync(ct);
        var memberIds = team.Members.Where(m => !m.IsDeleted).Select(m => m.UserId).ToList();
        if (!IsStageFullyScored(stage, scores, memberIds))
            return BadRequest(new { message = "Complete all marks (or mark Absent) before locking this stage." });

        var actorName = await GetUserNameAsync(userId.Value, ct);
        var now = DateTime.UtcNow;
        foreach (var sc in scores)
        {
            sc.Status = EvalScoreStatus.Locked;
            sc.LockedAtUtc = now;
            sc.LockedByUserId = userId.Value;
            sc.UpdatedAtUtc = now;
        }

        _context.EvalScoreAudits.Add(new EvalScoreAudit
        {
            CollegeId = collegeId.Value,
            StageId = stageId,
            TeamId = teamId,
            Action = "Lock",
            ActorUserId = userId.Value,
            ActorName = actorName,
            OccurredAtUtc = now,
            CreatedByUserId = userId.Value
        });

        await _context.SaveChangesAsync(ct);
        return Ok(new { locked = true });
    }

    [HttpPost("marking/team/{teamId:guid}/stage/{stageId:guid}/unlock")]
    public async Task<IActionResult> UnlockStageScores(Guid teamId, Guid stageId, [FromBody] UnlockStageRequest request, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();
        if (string.IsNullOrWhiteSpace(request.Reason))
            return BadRequest(new { message = "A reason is required to unlock marks." });

        var team = await _context.ProjectTeams.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound();

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound();
        if (!await IsHodForTrackAsync(collegeId.Value, track, userId.Value, ct)) return Forbid();

        var scores = await _context.EvalScores
            .Where(s => s.CollegeId == collegeId && s.TeamId == teamId && s.StageId == stageId)
            .ToListAsync(ct);
        if (scores.Count == 0 || scores.All(s => s.Status != EvalScoreStatus.Locked))
            return BadRequest(new { message = "This stage is not locked." });

        var actorName = await GetUserNameAsync(userId.Value, ct);
        var now = DateTime.UtcNow;
        foreach (var sc in scores)
        {
            sc.Status = EvalScoreStatus.Submitted;
            sc.LockedAtUtc = null;
            sc.LockedByUserId = null;
            sc.UpdatedAtUtc = now;
        }

        _context.EvalScoreAudits.Add(new EvalScoreAudit
        {
            CollegeId = collegeId.Value,
            StageId = stageId,
            TeamId = teamId,
            Action = "Unlock",
            Reason = request.Reason.Trim(),
            ActorUserId = userId.Value,
            ActorName = actorName,
            OccurredAtUtc = now,
            CreatedByUserId = userId.Value
        });

        await _context.SaveChangesAsync(ct);
        return Ok(new { unlocked = true });
    }

    #endregion

    #region 3. Student Submissions (Per-Slot, Window-Enforced) & Review Flow

    [HttpPost("submissions/stage/{stageId:guid}")]
    [RequestSizeLimit(25_000_000)]
    public async Task<IActionResult> SubmitForStage(
        Guid stageId,
        [FromForm] Guid? slotId,
        [FromForm] IFormFile? file,
        [FromForm] string? externalUrl,
        [FromForm] string? studentNote,
        CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var stage = await _context.EvalStages.AsNoTracking()
            .Include(s => s.Plan)
            .Include(s => s.SubmissionSlots.Where(sl => !sl.IsDeleted))
            .FirstOrDefaultAsync(s => s.Id == stageId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (stage == null || stage.Plan.Status != EvalPlanStatus.Published)
            return NotFound(new { message = "Published evaluation stage not found." });

        var slot = slotId.HasValue
            ? stage.SubmissionSlots.FirstOrDefault(sl => !sl.IsDeleted && sl.Id == slotId.Value)
            : null;
        if (stage.SubmissionSlots.Count > 0 && slot == null)
            return BadRequest(new { message = "Please select a valid submission slot." });

        var teamMembership = await _context.TeamMembers.AsNoTracking()
            .Include(m => m.ProjectTeam)
            .FirstOrDefaultAsync(m =>
                m.CollegeId == collegeId &&
                m.UserId == userId.Value &&
                !m.IsDeleted &&
                m.ProjectTeam != null &&
                !m.ProjectTeam.IsDeleted &&
                m.ProjectTeam.AcademicTrackId == stage.Plan.AcademicTrackId, ct);
        if (teamMembership == null) return Forbid();

        var teamId = teamMembership.ProjectTeamId;
        var existing = await _context.EvalSubmissions
            .FirstOrDefaultAsync(s =>
                s.CollegeId == collegeId &&
                s.StageId == stageId &&
                s.TeamId == teamId &&
                s.SubmissionSlotId == slotId, ct);

        var stageLocked = await _context.EvalScores.AsNoTracking()
            .AnyAsync(sc => sc.CollegeId == collegeId && sc.StageId == stageId && sc.TeamId == teamId && sc.Status == EvalScoreStatus.Locked, ct);
        if (stageLocked)
            return BadRequest(new { message = "This stage is already locked and no longer accepts submissions." });

        var now = DateTime.UtcNow;
        var isRevision = existing?.Status == EvalSubmissionStatus.RevisionRequested;
        if (now < stage.StartDateUtc)
            return BadRequest(new { message = $"Submissions open on {stage.StartDateUtc:dd MMM yyyy}." });
        if (now > stage.DueDateUtc && !isRevision)
            return BadRequest(new { message = $"Submission window closed on {stage.DueDateUtc:dd MMM yyyy}." });

        var hasFile = file != null && file.Length > 0;
        var trimmedUrl = string.IsNullOrWhiteSpace(externalUrl) ? null : externalUrl.Trim();

        if (slot != null)
        {
            if (slot.SlotType == EvalSubmissionType.File && !hasFile)
                return BadRequest(new { message = $"Please attach a file for '{slot.Label}'." });
            if (slot.SlotType == EvalSubmissionType.Url && trimmedUrl == null)
                return BadRequest(new { message = $"Please provide a valid URL for '{slot.Label}'." });
        }
        else if (!hasFile && trimmedUrl == null)
        {
            return BadRequest(new { message = "Attach a file or provide a link before submitting." });
        }

        if (trimmedUrl != null && !IsSafeHttpUrl(trimmedUrl))
            return BadRequest(new { message = "Please enter a valid http:// or https:// URL." });

        string? storageKey = existing?.StorageKey;
        string? fileName = existing?.FileName;
        string? contentType = existing?.ContentType;
        long? fileSize = existing?.FileSizeBytes;

        if (hasFile && file != null)
        {
            await using var stream = file.OpenReadStream();
            var stored = await _fileStorage.SaveEvaluationFileAsync(collegeId.Value, teamId, file.FileName, stream, ct);
            storageKey = stored.StorageKey;
            fileName = stored.FileName;
            contentType = stored.ContentType;
            fileSize = stored.FileSizeBytes;
        }

        var actorName = await GetUserNameAsync(userId.Value, ct);
        if (existing == null)
        {
            existing = new EvalSubmission
            {
                CollegeId = collegeId.Value,
                StageId = stageId,
                SubmissionSlotId = slotId,
                TeamId = teamId,
                CreatedByUserId = userId.Value
            };
            _context.EvalSubmissions.Add(existing);
        }

        existing.StorageKey = storageKey;
        existing.FileName = fileName;
        existing.ContentType = contentType;
        existing.FileSizeBytes = fileSize;
        existing.ExternalUrl = trimmedUrl ?? existing.ExternalUrl;
        existing.StudentNote = studentNote?.Trim();
        existing.Status = EvalSubmissionStatus.Pending;
        existing.SubmittedByUserId = userId.Value;
        existing.SubmittedByName = actorName;
        existing.SubmittedAtUtc = now;
        existing.UpdatedAtUtc = now;

        await _context.SaveChangesAsync(ct);
        return Ok(new { submission = MapSubmission(existing) });
    }

    [HttpPost("submissions/{submissionId:guid}/review")]
    public async Task<IActionResult> ReviewSubmission(Guid submissionId, [FromBody] ReviewSubmissionRequest request, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        if (request.Decision is not (EvalSubmissionStatus.Approved or EvalSubmissionStatus.RevisionRequested))
            return BadRequest(new { message = "Decision must be Approved or RevisionRequested." });
        if (request.Decision == EvalSubmissionStatus.RevisionRequested && string.IsNullOrWhiteSpace(request.Feedback))
            return BadRequest(new { message = "Feedback is required when requesting a revision." });

        var sub = await _context.EvalSubmissions
            .FirstOrDefaultAsync(s => s.Id == submissionId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (sub == null) return NotFound(new { message = "Submission not found." });

        var team = await _context.ProjectTeams.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == sub.TeamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound();

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound();

        var isGuide = team.GuideUserId == userId.Value;
        var canManage = await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct);
        if (!isGuide && !canManage) return Forbid();

        var actorName = await GetUserNameAsync(userId.Value, ct);
        sub.Status = request.Decision;
        sub.ReviewFeedback = request.Feedback?.Trim();
        sub.ReviewedByUserId = userId.Value;
        sub.ReviewedByName = actorName;
        sub.ReviewedAtUtc = DateTime.UtcNow;
        sub.UpdatedAtUtc = DateTime.UtcNow;

        await _context.SaveChangesAsync(ct);
        return Ok(new { submission = MapSubmission(sub) });
    }

    [HttpGet("submissions/{submissionId:guid}/download")]
    public async Task<IActionResult> DownloadSubmission(Guid submissionId, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var sub = await _context.EvalSubmissions.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == submissionId && s.CollegeId == collegeId && !s.IsDeleted, ct);
        if (sub == null || string.IsNullOrWhiteSpace(sub.StorageKey))
            return NotFound(new { message = "Submission file not found." });

        var team = await _context.ProjectTeams.AsNoTracking()
            .Include(t => t.Members.Where(m => !m.IsDeleted))
            .FirstOrDefaultAsync(t => t.Id == sub.TeamId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (team == null) return NotFound();

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound();

        var isMember = team.Members.Any(m => m.UserId == userId.Value);
        var isGuide = team.GuideUserId == userId.Value;
        var canManage = await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct);
        if (!isMember && !isGuide && !canManage) return Forbid();

        var (stream, contentType) = await _fileStorage.OpenReadAsync(sub.StorageKey, ct);
        return File(stream, string.IsNullOrWhiteSpace(contentType) ? "application/octet-stream" : contentType, sub.FileName ?? "submission");
    }

    #endregion

    #region 4. Results & Marksheet

    [HttpGet("results/track/{trackId:guid}")]
    public async Task<IActionResult> GetTrackResults(Guid trackId, CancellationToken ct)
    {
        var (collegeId, userId, _) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var track = await _context.AcademicTracks.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == trackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track == null) return NotFound();
        if (!await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct)) return Forbid();

        var plan = await _context.EvalPlans.AsNoTracking()
            .AsSplitQuery()
            .Include(p => p.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.Items.Where(i => !i.IsDeleted))
            .Include(p => p.Stages.Where(s => !s.IsDeleted)).ThenInclude(s => s.SubmissionSlots.Where(sl => !sl.IsDeleted))
            .FirstOrDefaultAsync(p => p.CollegeId == collegeId && p.AcademicTrackId == trackId, ct);

        if (plan == null)
        {
            return Ok(new TrackResultsDto
            {
                TrackId = trackId,
                TrackName = track.Name,
                HasPublishedPlan = false,
                TotalMaxMarks = 0,
                Stages = new(),
                Rows = new()
            });
        }

        var stages = plan.Stages.Where(s => !s.IsDeleted).OrderBy(s => s.OrderIndex).ToList();
        var stageIds = stages.Select(s => s.Id).ToList();

        var teams = await _context.ProjectTeams.AsNoTracking()
            .AsSplitQuery()
            .Include(t => t.GuideUser)
            .Include(t => t.Members.Where(m => !m.IsDeleted)).ThenInclude(m => m.User)
            .Where(t => t.CollegeId == collegeId && t.AcademicTrackId == trackId && !t.IsDeleted)
            .OrderBy(t => t.TeamCode)
            .ToListAsync(ct);

        var teamIds = teams.Select(t => t.Id).ToList();
        var scores = stageIds.Count > 0 && teamIds.Count > 0
            ? await _context.EvalScores.AsNoTracking()
                .Where(s => s.CollegeId == collegeId && stageIds.Contains(s.StageId) && teamIds.Contains(s.TeamId))
                .ToListAsync(ct)
            : new List<EvalScore>();

        var rows = new List<StudentResultRowDto>();
        foreach (var team in teams)
        {
            var teamScores = scores.Where(s => s.TeamId == team.Id).ToList();
            var memberIds = team.Members.Where(m => !m.IsDeleted).Select(m => m.UserId).ToList();
            foreach (var member in team.Members.Where(m => !m.IsDeleted).OrderBy(m => m.User?.EnrollmentOrEmployeeCode))
            {
                var stageMarks = new Dictionary<string, decimal?>();
                var stageStatuses = new Dictionary<string, string>();
                decimal totalEarned = 0m;
                bool allLocked = stages.Count > 0;

                foreach (var st in stages)
                {
                    var stScores = teamScores.Where(s => s.StageId == st.Id).ToList();
                    if (stScores.Count == 0)
                    {
                        stageMarks[st.Id.ToString()] = null;
                        stageStatuses[st.Id.ToString()] = "Empty";
                        allLocked = false;
                        continue;
                    }
                    var stStatus = IsStageFullyScored(st, stScores, memberIds) && stScores.All(s => s.Status == EvalScoreStatus.Locked)
                        ? "Locked"
                        : stScores.Any(s => s.Status == EvalScoreStatus.Submitted)
                            ? "Submitted"
                            : "Draft";
                    stageStatuses[st.Id.ToString()] = stStatus;
                    var earned = ComputeStageTotalForStudent(st, stScores, member.UserId);
                    stageMarks[st.Id.ToString()] = earned;
                    totalEarned += earned;
                    if (stStatus != "Locked") allLocked = false;
                }

                rows.Add(new StudentResultRowDto
                {
                    StudentId = member.UserId,
                    StudentName = member.User?.FullName ?? "Student",
                    EnrollmentCode = member.User?.EnrollmentOrEmployeeCode,
                    TeamId = team.Id,
                    TeamCode = team.TeamCode,
                    ProjectTitle = team.Title,
                    GuideName = team.GuideUser?.FullName,
                    StageMarks = stageMarks,
                    StageStatuses = stageStatuses,
                    TotalEarned = Math.Round(totalEarned, 2),
                    TotalMax = plan.TotalMaxMarks,
                    AllStagesLocked = allLocked
                });
            }
        }

        return Ok(new TrackResultsDto
        {
            TrackId = trackId,
            TrackName = track.Name,
            HasPublishedPlan = plan.Status == EvalPlanStatus.Published,
            TotalMaxMarks = plan.TotalMaxMarks,
            Stages = MapPlan(plan).Stages,
            Rows = rows
        });
    }

    [HttpGet("marking/team/{teamId:guid}/record-pdf")]
    public async Task<IActionResult> DownloadTeamRecordPdf(Guid teamId, CancellationToken ct)
    {
        var (collegeId, userId, role) = GetCaller();
        if (collegeId == null || userId == null) return Unauthorized();

        var team = await _context.ProjectTeams
            .AsNoTracking()
            .AsSplitQuery()
            .Include(t => t.College)
            .Include(t => t.Department)
            .Include(t => t.GuideUser)
            .Include(t => t.Members.Where(m => !m.IsDeleted))
                .ThenInclude(m => m.User)
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId.Value && !t.IsDeleted, ct);

        if (team == null) return NotFound(new { message = "Team not found." });

        var track = await _context.AcademicTracks
            .AsNoTracking()
            .Include(t => t.CoordinatorUser)
            .Include(t => t.AcademicSession)
            .Include(t => t.SemesterTerm)
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId.Value && !t.IsDeleted, ct);

        if (track == null) return NotFound(new { message = "Track not found." });

        var isGuide = team.GuideUserId == userId.Value;
        var canManage = await CanManageTrackAsync(collegeId.Value, track, userId.Value, ct);
        var isMember = team.Members.Any(m => !m.IsDeleted && m.UserId == userId.Value);

        if (!isGuide && !canManage && !isMember)
            return Forbid();

        var plan = await _context.EvalPlans
            .AsNoTracking()
            .AsSplitQuery()
            .Include(p => p.Stages.Where(s => !s.IsDeleted))
                .ThenInclude(s => s.Items.Where(i => !i.IsDeleted))
            .Include(p => p.Stages.Where(s => !s.IsDeleted))
                .ThenInclude(s => s.SubmissionSlots.Where(sl => !sl.IsDeleted))
            .FirstOrDefaultAsync(p => p.AcademicTrackId == track.Id && p.CollegeId == collegeId.Value && !p.IsDeleted, ct);

        if (plan == null)
            return NotFound(new { message = "No evaluation plan found for this track." });

        var activeStages = plan.Stages
            .Where(s => !s.IsDeleted)
            .OrderBy(s => s.OrderIndex)
            .ToList();

        if (activeStages.Count == 0)
            return BadRequest(new { message = "Evaluation plan has no stages yet." });

        var stageIds = activeStages.Select(s => s.Id).ToList();

        var submissions = await _context.EvalSubmissions
            .AsNoTracking()
            .Where(s => s.CollegeId == collegeId && s.TeamId == team.Id && stageIds.Contains(s.StageId) && !s.IsDeleted)
            .ToListAsync(ct);

        var scores = await _context.EvalScores
            .AsNoTracking()
            .Where(s => s.CollegeId == collegeId && s.TeamId == team.Id && stageIds.Contains(s.StageId))
            .ToListAsync(ct);

        var activeMembers = team.Members
            .Where(m => !m.IsDeleted)
            .OrderBy(m => m.User?.EnrollmentOrEmployeeCode ?? string.Empty)
            .ThenBy(m => m.User?.FullName ?? string.Empty)
            .ToList();

        var memberIds = activeMembers.Select(m => m.UserId).ToList();

        if (isMember && !isGuide && !canManage)
        {
            var allLocked = activeStages.All(st =>
            {
                var stScores = scores.Where(s => s.StageId == st.Id).ToList();
                return stScores.Count > 0
                    && IsStageFullyScored(st, stScores, memberIds)
                    && stScores.All(s => s.Status == EvalScoreStatus.Locked);
            });

            if (!allLocked)
                return Forbid();
        }

        var hodName = await _context.Users
            .AsNoTracking()
            .Where(u => u.CollegeId == collegeId
                        && u.DepartmentId == team.DepartmentId
                        && u.Role == UserRole.HOD
                        && !u.IsDeleted)
            .Select(u => u.FullName)
            .FirstOrDefaultAsync(ct);

        static string FormatScore(decimal value) =>
            value == Math.Truncate(value)
                ? ((int)value).ToString()
                : value.ToString("0.##");

        static string FormatPdfDate(DateTime? utc) =>
            utc.HasValue
                ? utc.Value.ToLocalTime().ToString("dd MMM yyyy")
                : string.Empty;

        var students = activeMembers
            .Select(m => new EvalRecordStudent(
                m.User?.FullName ?? "Student",
                m.User?.EnrollmentOrEmployeeCode ?? "—"))
            .ToList();

        var stagePages = new List<EvalRecordStagePage>();
        var consolidatedRows = new List<EvalRecordConsolidatedRow>();
        var grandTotals = new decimal[students.Count];
        var studentHasAnyScore = new bool[students.Count];
        DateTime? latestOverallDate = null;

        for (int sIdx = 0; sIdx < activeStages.Count; sIdx++)
        {
            var st = activeStages[sIdx];
            var stScores = scores.Where(s => s.StageId == st.Id).ToList();
            var stSubs = submissions.Where(s => s.StageId == st.Id).ToList();
            var activeItems = st.Items.Where(i => !i.IsDeleted).OrderBy(i => i.OrderIndex).ToList();
            var activeSlots = st.SubmissionSlots.Where(sl => !sl.IsDeleted).OrderBy(sl => sl.OrderIndex).ToList();

            var stageLatestUtc = stScores
                .Select(sc => (DateTime?)sc.UpdatedAtUtc)
                .Max();
            if (stageLatestUtc.HasValue && (!latestOverallDate.HasValue || stageLatestUtc > latestOverallDate))
                latestOverallDate = stageLatestUtc;

            var itemRows = new List<EvalRecordItemRow>();
            for (int iIdx = 0; iIdx < activeItems.Count; iIdx++)
            {
                var item = activeItems[iIdx];
                var cells = new List<string>(activeMembers.Count);

                foreach (var member in activeMembers)
                {
                    if (item.Scope == EvalScope.Team)
                    {
                        var sc = stScores.FirstOrDefault(x => x.ItemId == item.Id && x.StudentId == null);
                        if (sc == null) cells.Add(string.Empty);
                        else if (sc.IsAbsent) cells.Add("AB");
                        else if (sc.Marks.HasValue) cells.Add(FormatScore(sc.Marks.Value));
                        else cells.Add(string.Empty);
                    }
                    else
                    {
                        var sc = stScores.FirstOrDefault(x => x.ItemId == item.Id && x.StudentId == member.UserId);
                        if (sc == null) cells.Add(string.Empty);
                        else if (sc.IsAbsent) cells.Add("AB");
                        else if (sc.Marks.HasValue) cells.Add(FormatScore(sc.Marks.Value));
                        else cells.Add(string.Empty);
                    }
                }

                itemRows.Add(new EvalRecordItemRow(iIdx + 1, item.Title, item.MaxMarks, cells));
            }

            var studentTotals = new List<string>(activeMembers.Count);
            var consolidatedCells = new List<string>(activeMembers.Count);

            for (int mIdx = 0; mIdx < activeMembers.Count; mIdx++)
            {
                var member = activeMembers[mIdx];
                var relevantScores = activeItems.Select(item =>
                    item.Scope == EvalScope.Team
                        ? stScores.FirstOrDefault(x => x.ItemId == item.Id && x.StudentId == null)
                        : stScores.FirstOrDefault(x => x.ItemId == item.Id && x.StudentId == member.UserId))
                    .Where(x => x != null)
                    .ToList();

                if (relevantScores.Count == 0)
                {
                    studentTotals.Add(string.Empty);
                    consolidatedCells.Add(string.Empty);
                    continue;
                }

                var allAbsent = relevantScores.Count == activeItems.Count && relevantScores.All(x => x!.IsAbsent);
                if (allAbsent)
                {
                    studentTotals.Add("AB");
                    consolidatedCells.Add("AB");
                    studentHasAnyScore[mIdx] = true;
                    continue;
                }

                var total = ComputeStageTotalForStudent(st, stScores, member.UserId);
                var formatted = FormatScore(total);
                studentTotals.Add(formatted);
                consolidatedCells.Add(formatted);
                grandTotals[mIdx] += total;
                studentHasAnyScore[mIdx] = true;
            }

            var checklist = activeSlots.Select(slot =>
            {
                var latestSub = stSubs
                    .Where(sub => sub.SubmissionSlotId == slot.Id)
                    .OrderByDescending(sub => sub.SubmittedAtUtc)
                    .FirstOrDefault();

                var isChecked = latestSub != null
                    && (latestSub.Status == EvalSubmissionStatus.Pending
                        || latestSub.Status == EvalSubmissionStatus.Approved);

                return new EvalRecordChecklistRow(slot.Label, isChecked);
            }).ToList();

            var stageRemark = stScores
                .Where(sc => !string.IsNullOrWhiteSpace(sc.Remarks))
                .OrderByDescending(sc => sc.UpdatedAtUtc)
                .Select(sc => sc.Remarks!.Trim())
                .FirstOrDefault();

            var stageMax = activeItems.Sum(i => i.MaxMarks);
            stagePages.Add(new EvalRecordStagePage(
                st.Title,
                FormatPdfDate(stageLatestUtc ?? st.DueDateUtc),
                stageMax,
                itemRows,
                studentTotals,
                checklist,
                stageRemark));

            consolidatedRows.Add(new EvalRecordConsolidatedRow(
                sIdx + 1,
                st.Title,
                stageMax,
                consolidatedCells));
        }

        var grandTotalCells = new List<string>(activeMembers.Count);
        for (int mIdx = 0; mIdx < activeMembers.Count; mIdx++)
        {
            grandTotalCells.Add(studentHasAnyScore[mIdx] ? FormatScore(grandTotals[mIdx]) : string.Empty);
        }

        var deptCode = !string.IsNullOrWhiteSpace(team.Department?.Code)
            ? team.Department.Code
            : team.Department?.Name ?? "CSE";

        var model = new EvalRecordPdfModel(
            CollegeName: team.College?.Name ?? "College",
            DepartmentCode: deptCode,
            AcademicSession: track.AcademicSession?.Label ?? "—",
            Semester: track.SemesterTerm?.SemesterName ?? track.Name,
            GroupNo: team.TeamCode,
            ProjectTitle: team.Title,
            ConsolidatedDateText: FormatPdfDate(latestOverallDate ?? DateTime.UtcNow),
            GuideName: team.GuideUser?.FullName ?? string.Empty,
            CoordinatorName: track.CoordinatorUser?.FullName ?? string.Empty,
            HodName: hodName ?? string.Empty,
            TotalMaxMarks: plan.TotalMaxMarks,
            Students: students,
            StagePages: stagePages,
            ConsolidatedRows: consolidatedRows,
            GrandTotals: grandTotalCells);

        var pdfBytes = EvalRecordPdfGenerator.Generate(model);
        var safeCode = string.Concat(team.TeamCode.Select(ch => char.IsLetterOrDigit(ch) || ch == '-' || ch == '_' ? ch : '_'));
        return File(pdfBytes, "application/pdf", $"{safeCode}_Evaluation_Record.pdf");
    }

    #endregion
}
