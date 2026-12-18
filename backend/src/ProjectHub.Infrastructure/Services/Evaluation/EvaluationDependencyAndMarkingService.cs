using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;

namespace ProjectHub.Infrastructure.Services.Evaluation;

/// <summary>
/// Backend Dependency &amp; Marks Engine.
/// Calculates per-team stage unlock state, lock reasons, automatic Guide-approval marks,
/// flexible group totals, and Policy A/B/C exemption normalization.
/// </summary>
public class EvaluationDependencyAndMarkingService
{
    private readonly ProjectHubDbContext _context;

    public EvaluationDependencyAndMarkingService(ProjectHubDbContext context)
    {
        _context = context;
    }

    public async Task<List<TeamStageProgress>> RecalculateTeamProgressAsync(
        Guid collegeId,
        Guid teamId,
        EvaluationPlanVersion version,
        string roundingPolicy,
        CancellationToken ct)
    {
        var stages = version.Stages
            .Where(s => !s.IsDeleted)
            .OrderBy(s => s.OrderIndex)
            .ToList();

        var dependencies = version.Dependencies
            .Where(d => !d.IsDeleted)
            .ToList();

        var existingProgress = await _context.TeamStageProgresses
            .Where(p => p.CollegeId == collegeId && p.ProjectTeamId == teamId && p.EvaluationPlanVersionId == version.Id && !p.IsDeleted)
            .ToListAsync(ct);

        var submissions = await _context.RequirementSubmissions
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == teamId && !s.IsDeleted)
            .ToListAsync(ct);

        var selections = await _context.TeamArtifactSelections
            .Where(s => s.CollegeId == collegeId && s.ProjectTeamId == teamId && !s.IsDeleted)
            .ToListAsync(ct);

        var adjustments = await _context.EvaluationAdjustmentRequests
            .Where(a => a.CollegeId == collegeId && a.ProjectTeamId == teamId && !a.IsDeleted)
            .ToListAsync(ct);

        var evalRecords = await _context.TeamStageEvaluationRecords
            .Where(r => r.CollegeId == collegeId && r.ProjectTeamId == teamId && !r.IsDeleted)
            .ToListAsync(ct);

        var overrides = await _context.TeamRequirementOverrides
            .Where(o => o.CollegeId == collegeId && o.ProjectTeamId == teamId && !o.IsDeleted)
            .ToListAsync(ct);

        var progressByStage = new Dictionary<Guid, TeamStageProgress>();
        var resultList = new List<TeamStageProgress>();

        foreach (var stage in stages)
        {
            var progress = existingProgress.FirstOrDefault(p => p.StageConfigId == stage.Id);
            if (progress == null)
            {
                progress = new TeamStageProgress
                {
                    CollegeId = collegeId,
                    ProjectTeamId = teamId,
                    EvaluationPlanVersionId = version.Id,
                    StageConfigId = stage.Id,
                    OriginalMaxMarks = stage.MaxMarks,
                    ApplicableMaxMarks = stage.MaxMarks,
                };
                _context.TeamStageProgresses.Add(progress);
            }

            // 1. Evaluate Dependencies for this stage
            var lockReasons = new List<string>();
            var stageDeps = dependencies.Where(d => d.StageConfigId == stage.Id && d.IsBlocking).ToList();

            if (stage.StartDateUtc.HasValue && DateTime.UtcNow < stage.StartDateUtc.Value)
            {
                lockReasons.Add($"Opens on {stage.StartDateUtc.Value:MMM dd, yyyy}");
            }

            foreach (var dep in stageDeps)
            {
                if (dep.DependencyType == DependencyType.DateAvailability && dep.UnlockDateUtc.HasValue && DateTime.UtcNow < dep.UnlockDateUtc.Value)
                {
                    lockReasons.Add($"Scheduled unlock: {dep.UnlockDateUtc.Value:MMM dd, yyyy}");
                }
                else if (dep.PrerequisiteStageConfigId.HasValue)
                {
                    var prereqStage = stages.FirstOrDefault(s => s.Id == dep.PrerequisiteStageConfigId.Value);
                    var prereqProgress = progressByStage.GetValueOrDefault(dep.PrerequisiteStageConfigId.Value);

                    if (prereqStage != null && prereqProgress != null)
                    {
                        if (dep.DependencyType == DependencyType.MinimumMarks && dep.MinimumMarks.HasValue)
                        {
                            if (prereqProgress.FinalMarks < dep.MinimumMarks.Value)
                                lockReasons.Add($"{prereqStage.Title}: Minimum {dep.MinimumMarks.Value:0.##} marks required");
                        }
                        else if (dep.DependencyType == DependencyType.EvaluationCompleted)
                        {
                            if (prereqProgress.Status != StageProgressStatus.Evaluated && prereqProgress.Status != StageProgressStatus.Completed)
                                lockReasons.Add($"{prereqStage.Title}: Evaluation pending");
                        }
                        else
                        {
                            // PreviousStageCompleted / PrerequisiteStageCompleted / GuideApproval
                            if (prereqProgress.Status != StageProgressStatus.Completed && prereqProgress.Status != StageProgressStatus.Evaluated)
                            {
                                var prereqBlockers = GetStageBlockingReasons(prereqStage, submissions, selections, adjustments, evalRecords, overrides);
                                if (prereqBlockers.Count > 0)
                                    lockReasons.AddRange(prereqBlockers.Select(b => $"{prereqStage.Title} — {b}"));
                                else
                                    lockReasons.Add($"{prereqStage.Title}: Not yet completed");
                            }
                        }
                    }
                }
                else if (dep.PrerequisiteRequirementId.HasValue)
                {
                    var reqSub = submissions.FirstOrDefault(s => s.RequirementId == dep.PrerequisiteRequirementId.Value);
                    if (reqSub == null || (reqSub.Status != RequirementSubmissionStatus.Approved && reqSub.Status != RequirementSubmissionStatus.Exempted))
                    {
                        lockReasons.Add(dep.Description ?? "Prerequisite requirement approval pending");
                    }
                }
            }

            bool isUnlocked = lockReasons.Count == 0;
            progress.IsUnlocked = isUnlocked;
            progress.LockReasonsJson = JsonSerializer.Serialize(lockReasons);
            if (isUnlocked && progress.UnlockedAtUtc == null)
                progress.UnlockedAtUtc = DateTime.UtcNow;

            // 2. Calculate Marks (Requirements + Flexible Groups + Rubric Evaluations)
            CalculateStageMarks(stage, progress, submissions, selections, adjustments, evalRecords, overrides, roundingPolicy);

            // 3. Determine Stage Progress Status
            progress.Status = ComputeStageStatus(stage, progress, isUnlocked, submissions, selections, adjustments, evalRecords, overrides);

            progressByStage[stage.Id] = progress;
            resultList.Add(progress);
        }

        return resultList;
    }

    private static List<string> GetStageBlockingReasons(
        EvaluationStageConfig stage,
        List<RequirementSubmission> submissions,
        List<TeamArtifactSelection> selections,
        List<EvaluationAdjustmentRequest> adjustments,
        List<TeamStageEvaluationRecord> evalRecords,
        List<TeamRequirementOverride> overrides)
    {
        var reasons = new List<string>();

        foreach (var req in stage.Requirements.Where(r => !r.IsDeleted && r.BlocksNextStage && r.FlexibleGroupId == null))
        {
            var ov = overrides.FirstOrDefault(o => o.RequirementId == req.Id);
            if (ov?.IsRemoved == true) continue;
            var effectiveTitle = string.IsNullOrWhiteSpace(ov?.CustomTitle) ? req.Title : ov!.CustomTitle!;

            var sub = submissions.FirstOrDefault(s => s.RequirementId == req.Id);
            var adj = adjustments.FirstOrDefault(a => a.RequirementId == req.Id && a.Status == AdjustmentRequestStatus.PendingReview);

            if (adj != null)
            {
                reasons.Add($"{effectiveTitle}: Adjustment request pending review");
                continue;
            }

            if (sub == null)
                reasons.Add($"{effectiveTitle}: Pending submission");
            else if (sub.Status == RequirementSubmissionStatus.Submitted || sub.Status == RequirementSubmissionStatus.UnderReview)
                reasons.Add($"{effectiveTitle}: Guide review pending");
            else if (sub.Status == RequirementSubmissionStatus.ChangesRequested)
                reasons.Add($"{effectiveTitle}: Changes requested");
            else if (sub.Status == RequirementSubmissionStatus.Rejected)
                reasons.Add($"{effectiveTitle}: Rejected");
        }

        foreach (var grp in stage.FlexibleGroups.Where(g => !g.IsDeleted && g.BlocksNextStage))
        {
            var grpSelections = selections.Where(s => s.FlexibleGroupId == grp.Id).ToList();
            var approvedArtifactSubmissions = submissions
                .Where(s => s.StageConfigId == stage.Id &&
                            s.ArtifactSelectionId.HasValue &&
                            grpSelections.Any(sel => sel.Id == s.ArtifactSelectionId.Value) &&
                            (s.Status == RequirementSubmissionStatus.Approved || s.Status == RequirementSubmissionStatus.Exempted))
                .Select(s => s.ArtifactSelectionId!.Value)
                .Distinct()
                .Count();

            if (approvedArtifactSubmissions < grp.MinRequiredSelections)
            {
                reasons.Add($"{grp.Name}: {approvedArtifactSubmissions} of {grp.MinRequiredSelections} approved");
            }
        }

        if (stage.RubricCriteria.Any(c => !c.IsDeleted))
        {
            var stageEvals = evalRecords.Where(r => r.StageConfigId == stage.Id).ToList();
            if (stageEvals.Count == 0)
                reasons.Add("Evaluation assessment pending");
        }

        return reasons;
    }

    private static void CalculateStageMarks(
        EvaluationStageConfig stage,
        TeamStageProgress progress,
        List<RequirementSubmission> submissions,
        List<TeamArtifactSelection> selections,
        List<EvaluationAdjustmentRequest> adjustments,
        List<TeamStageEvaluationRecord> evalRecords,
        List<TeamRequirementOverride> overrides,
        string roundingPolicy)
    {
        progress.OriginalMaxMarks = stage.MaxMarks;
        if (!stage.IsGraded || stage.MaxMarks <= 0)
        {
            progress.ApplicableMaxMarks = 0m;
            progress.EarnedMarks = 0m;
            progress.NormalizedMarks = 0m;
            progress.FinalMarks = 0m;
            return;
        }

        decimal applicableMax = 0m;
        decimal earned = 0m;

        // A. Standard Requirements
        foreach (var req in stage.Requirements.Where(r => !r.IsDeleted && r.FlexibleGroupId == null))
        {
            var ov = overrides.FirstOrDefault(o => o.RequirementId == req.Id);
            if (ov?.IsRemoved == true) continue;
            var effectiveMax = ov?.CustomMaxMarks ?? req.MaxMarks;

            if (req.EvaluationMethod is RequirementEvaluationMethod.FixedAfterApproval or RequirementEvaluationMethod.ManualMarks)
            {
                var sub = submissions.FirstOrDefault(s => s.RequirementId == req.Id);
                var approvedNa = adjustments.Any(a =>
                    a.RequirementId == req.Id &&
                    a.RequestType == AdjustmentRequestType.NaExemption &&
                    a.Status == AdjustmentRequestStatus.Approved);

                if (approvedNa && stage.ExemptionPolicy == ExemptionMarkingPolicy.ProportionalNormalization)
                {
                    // Excluded from applicableMax; normalized below
                    continue;
                }

                applicableMax += effectiveMax;
                if (sub != null && sub.Status == RequirementSubmissionStatus.Approved)
                {
                    earned += Math.Min(sub.AwardedMarks, effectiveMax);
                }
            }
        }

        // B. Flexible Groups (distinct approved artifact submissions, capped at Group.MaxMarks)
        foreach (var grp in stage.FlexibleGroups.Where(g => !g.IsDeleted))
        {
            applicableMax += grp.MaxMarks;
            var grpSelections = selections.Where(s => s.FlexibleGroupId == grp.Id).ToList();
            var distinctApprovedCount = submissions
                .Where(s => s.StageConfigId == stage.Id &&
                            s.ArtifactSelectionId.HasValue &&
                            grpSelections.Any(sel => sel.Id == s.ArtifactSelectionId.Value) &&
                            s.Status == RequirementSubmissionStatus.Approved)
                .Select(s => s.ArtifactSelectionId!.Value)
                .Distinct()
                .Count();

            var grpEarned = Math.Min(distinctApprovedCount * grp.MarksPerArtifact, grp.MaxMarks);
            earned += grpEarned;
        }

        // C. Rubric Evaluations (Team-level + Individual average/latest for stage summary)
        var criteria = stage.RubricCriteria.Where(c => !c.IsDeleted).ToList();
        if (criteria.Count > 0)
        {
            applicableMax += criteria.Sum(c => c.MaxMarks);
            var stageRecords = evalRecords.Where(r => r.StageConfigId == stage.Id).ToList();
            if (stageRecords.Count > 0)
            {
                foreach (var crit in criteria)
                {
                    var critRecords = stageRecords.Where(r => r.RubricCriterionId == crit.Id).ToList();
                    if (critRecords.Count == 0) continue;

                    if (crit.ScoringType == CriterionScoringType.Team)
                    {
                        var agg = AggregateScores(critRecords.Select(r => r.Score).ToList(), stage.MultiEvaluatorPolicy);
                        earned += Math.Min(agg, crit.MaxMarks);
                    }
                    else
                    {
                        // For team summary, average across students (individual marks are stored per student in TeamStageEvaluationRecord)
                        var byStudent = critRecords
                            .Where(r => r.StudentUserId.HasValue)
                            .GroupBy(r => r.StudentUserId!.Value)
                            .Select(g => AggregateScores(g.Select(x => x.Score).ToList(), stage.MultiEvaluatorPolicy))
                            .ToList();
                        if (byStudent.Count > 0)
                            earned += Math.Min(byStudent.Average(), crit.MaxMarks);
                    }
                }

                if (stageRecords.Any(r => r.MarksStatus == MarksStatus.Published))
                    progress.MarksStatus = MarksStatus.Published;
                else if (stageRecords.Any(r => r.MarksStatus == MarksStatus.Finalized))
                    progress.MarksStatus = MarksStatus.Finalized;
                else
                    progress.MarksStatus = MarksStatus.ProvisionallyAwarded;
            }
        }
        else if (earned > 0 && progress.MarksStatus == MarksStatus.NotEvaluated)
        {
            progress.MarksStatus = MarksStatus.ProvisionallyAwarded;
        }

        progress.ApplicableMaxMarks = applicableMax;
        progress.EarnedMarks = ApplyRounding(Math.Min(earned, applicableMax), roundingPolicy);

        if (applicableMax <= 0m)
        {
            // All requirements exempted -> requires admin intervention, never divide by zero
            progress.NormalizedMarks = 0m;
            progress.FinalMarks = 0m;
            progress.DownstreamReviewFlagged = true;
        }
        else if (applicableMax < stage.MaxMarks && stage.ExemptionPolicy == ExemptionMarkingPolicy.ProportionalNormalization)
        {
            var normalized = (earned / applicableMax) * stage.MaxMarks;
            normalized = Math.Min(normalized, stage.MaxMarks);
            progress.NormalizedMarks = ApplyRounding(normalized, roundingPolicy);
            progress.FinalMarks = progress.NormalizedMarks;
        }
        else
        {
            progress.NormalizedMarks = progress.EarnedMarks;
            progress.FinalMarks = Math.Min(progress.EarnedMarks, stage.MaxMarks);
        }
    }

    private static decimal AggregateScores(List<decimal> scores, MultiEvaluatorAggregationPolicy policy)
    {
        if (scores.Count == 0) return 0m;
        return policy switch
        {
            MultiEvaluatorAggregationPolicy.Highest => scores.Max(),
            MultiEvaluatorAggregationPolicy.AdminOverride => scores.Last(),
            _ => scores.Average()
        };
    }

    private static decimal ApplyRounding(decimal value, string policy) => policy switch
    {
        "Whole" => Math.Round(value, 0, MidpointRounding.AwayFromZero),
        "NearestHalf" => Math.Round(value * 2m, 0, MidpointRounding.AwayFromZero) / 2m,
        _ => Math.Round(value, 2, MidpointRounding.AwayFromZero)
    };

    private static StageProgressStatus ComputeStageStatus(
        EvaluationStageConfig stage,
        TeamStageProgress progress,
        bool isUnlocked,
        List<RequirementSubmission> submissions,
        List<TeamArtifactSelection> selections,
        List<EvaluationAdjustmentRequest> adjustments,
        List<TeamStageEvaluationRecord> evalRecords,
        List<TeamRequirementOverride> overrides)
    {
        if (!isUnlocked) return StageProgressStatus.Locked;

        var blockers = GetStageBlockingReasons(stage, submissions, selections, adjustments, evalRecords, overrides);
        if (blockers.Count == 0)
        {
            if (stage.RubricCriteria.Any(c => !c.IsDeleted))
            {
                return progress.MarksStatus is MarksStatus.Finalized or MarksStatus.Published
                    ? StageProgressStatus.Completed
                    : StageProgressStatus.Evaluated;
            }
            return StageProgressStatus.Completed;
        }

        var stageSubs = submissions.Where(s => s.StageConfigId == stage.Id).ToList();
        if (stageSubs.Any(s => s.Status == RequirementSubmissionStatus.ChangesRequested || s.Status == RequirementSubmissionStatus.Rejected))
            return StageProgressStatus.ChangesRequested;

        if (stageSubs.Any(s => s.Status == RequirementSubmissionStatus.Submitted || s.Status == RequirementSubmissionStatus.UnderReview))
            return StageProgressStatus.AwaitingReview;

        if (stage.RubricCriteria.Any(c => !c.IsDeleted) &&
            stage.Requirements.Where(r => !r.IsDeleted && r.BlocksNextStage).All(r =>
                stageSubs.Any(s => s.RequirementId == r.Id && (s.Status == RequirementSubmissionStatus.Approved || s.Status == RequirementSubmissionStatus.Exempted))))
        {
            return StageProgressStatus.ReadyForEvaluation;
        }

        if (stageSubs.Count > 0 || selections.Any(s => stage.FlexibleGroups.Any(g => g.Id == s.FlexibleGroupId)))
            return StageProgressStatus.InProgress;

        return StageProgressStatus.Available;
    }
}
