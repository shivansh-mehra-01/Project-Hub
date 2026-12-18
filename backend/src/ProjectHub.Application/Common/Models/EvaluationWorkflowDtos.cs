namespace ProjectHub.Application.Common.Models;

public class EvaluationPlanDetailDto
{
    public Guid Id { get; set; }
    public Guid DepartmentId { get; set; }
    public Guid AcademicTrackId { get; set; }
    public string TrackName { get; set; } = string.Empty;
    public string AcademicYear { get; set; } = string.Empty;
    public string? SemesterName { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string TemplateKey { get; set; } = "engineering-default";
    public string Status { get; set; } = "Draft";
    public int CurrentVersionNumber { get; set; }
    public Guid? PublishedVersionId { get; set; }
    public decimal DeclaredMaxMarks { get; set; }
    public string RoundingPolicy { get; set; } = "TwoDecimals";
    public bool ResultsPublished { get; set; }
    public DateTime? ResultsPublishedAtUtc { get; set; }
    public EvaluationPlanVersionDto ActiveVersion { get; set; } = new();
    public List<EvaluationPlanVersionSummaryDto> Versions { get; set; } = new();
}

public class EvaluationPlanVersionSummaryDto
{
    public Guid Id { get; set; }
    public int VersionNumber { get; set; }
    public string Status { get; set; } = "Draft";
    public string? ChangeSummary { get; set; }
    public DateTime? PublishedAtUtc { get; set; }
    public string CreatedByRole { get; set; } = string.Empty;
}

public class EvaluationPlanVersionDto
{
    public Guid Id { get; set; }
    public int VersionNumber { get; set; }
    public string Status { get; set; } = "Draft";
    public string? ChangeSummary { get; set; }
    public List<EvaluationStageConfigDto> Stages { get; set; } = new();
    public List<StageDependencyDto> Dependencies { get; set; } = new();
}

public class EvaluationStageConfigDto
{
    public Guid? Id { get; set; }
    public int OrderIndex { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public string StageType { get; set; } = "Documentation";
    public string EvaluatorType { get; set; } = "FacultyGuide";
    public string ReviewerRole { get; set; } = "FacultyGuide";
    public bool IsGraded { get; set; } = true;
    public decimal MaxMarks { get; set; }
    public string AssessmentScope { get; set; } = "Team";
    public int? ImplementationTargetPct { get; set; }
    public DateTime? StartDateUtc { get; set; }
    public DateTime? SubmissionDeadlineUtc { get; set; }
    public DateTime? EvaluationDateUtc { get; set; }
    public string LateSubmissionPolicy { get; set; } = "AllowNoPenalty";
    public bool AllowResubmission { get; set; } = true;
    public bool AllowReopening { get; set; } = true;
    public string ExemptionPolicy { get; set; } = "EquivalentAlternative";
    public string MultiEvaluatorPolicy { get; set; } = "Average";
    public List<EvaluationRequirementDto> Requirements { get; set; } = new();
    public List<FlexibleRequirementGroupDto> FlexibleGroups { get; set; } = new();
    public List<EvaluationStageRubricCriterionDto> RubricCriteria { get; set; } = new();
}

public class StageDependencyDto
{
    public Guid? Id { get; set; }
    public Guid StageConfigId { get; set; }
    public int? StageOrderIndex { get; set; }
    public string DependencyType { get; set; } = "PreviousStageCompleted";
    public Guid? PrerequisiteStageConfigId { get; set; }
    public int? PrerequisiteStageOrderIndex { get; set; }
    public Guid? PrerequisiteRequirementId { get; set; }
    public Guid? PrerequisiteGroupId { get; set; }
    public decimal? MinimumMarks { get; set; }
    public DateTime? UnlockDateUtc { get; set; }
    public bool IsBlocking { get; set; } = true;
    public string? Description { get; set; }
}

public class FlexibleRequirementGroupDto
{
    public Guid? Id { get; set; }
    public string Name { get; set; } = "Technical Design Artifacts";
    public string? Description { get; set; }
    public decimal MaxMarks { get; set; } = 4m;
    public int MinRequiredSelections { get; set; } = 4;
    public int MaxAllowedSelections { get; set; } = 6;
    public decimal MarksPerArtifact { get; set; } = 1m;
    public List<string> AvailableOptions { get; set; } = new();
    public bool AllowCustomArtifacts { get; set; } = true;
    public bool AllowAlternatives { get; set; } = true;
    public bool AllowExemptions { get; set; } = true;
    public bool RequireSelectionApproval { get; set; } = true;
    public bool BlocksNextStage { get; set; } = true;
    public string ReviewerRole { get; set; } = "FacultyGuide";
    public string EvaluationMethod { get; set; } = "FlexibleGroup";
}

public class EvaluationRequirementDto
{
    public Guid? Id { get; set; }
    public Guid? FlexibleGroupId { get; set; }
    public int OrderIndex { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public string RequirementType { get; set; } = "Document";
    public string EvaluationMethod { get; set; } = "FixedAfterApproval";
    public decimal MaxMarks { get; set; }
    public bool IsMandatory { get; set; } = true;
    public bool BlocksNextStage { get; set; } = true;
    public string? ConditionalApplicabilityRule { get; set; }
    public string AllowedFormats { get; set; } = "pdf,docx";
    public long MaxFileSizeBytes { get; set; } = 25 * 1024 * 1024;
    public int MaxFileCount { get; set; } = 1;
    public bool AllowFileSubmission { get; set; } = true;
    public bool AllowUrlSubmission { get; set; }
    public bool AllowTextSubmission { get; set; }
    public bool AllowExistingDeliverableRef { get; set; }
    public string ReviewerRole { get; set; } = "FacultyGuide";
    public string EvaluatorRole { get; set; } = "FacultyGuide";
    public string AssessmentScope { get; set; } = "Team";
    public DateTime? OpeningDateUtc { get; set; }
    public DateTime? DeadlineUtc { get; set; }
    public bool AllowResubmission { get; set; } = true;
    public bool AllowAlternativeSubmission { get; set; } = true;
    public bool AllowExemption { get; set; } = true;
}

public class EvaluationStageRubricCriterionDto
{
    public Guid? Id { get; set; }
    public int OrderIndex { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal MaxMarks { get; set; }
    public string ScoringType { get; set; } = "Team";
}

public class SaveEvaluationPlanRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string TemplateKey { get; set; } = "engineering-default";
    public decimal DeclaredMaxMarks { get; set; } = 100m;
    public string RoundingPolicy { get; set; } = "TwoDecimals";
    public string? ChangeSummary { get; set; }
    public List<EvaluationStageConfigDto> Stages { get; set; } = new();
    public List<StageDependencyDto> Dependencies { get; set; } = new();
}

public class PlanValidationResultDto
{
    public bool IsValid { get; set; }
    public List<string> Errors { get; set; } = new();
    public List<string> Warnings { get; set; } = new();
}

public class PlanAmendmentImpactDto
{
    public int AffectedTeamsCount { get; set; }
    public int ExistingSubmissionsCount { get; set; }
    public int FinalizedMarksCount { get; set; }
    public List<string> Notes { get; set; } = new();
}

public class CreatePlanAmendmentRequest
{
    public string ChangeSummary { get; set; } = string.Empty;
    public bool ConfirmImpact { get; set; }
}

public class TeamEvaluationJourneyDto
{
    public Guid TeamId { get; set; }
    public string TeamCode { get; set; } = string.Empty;
    public string? TeamName { get; set; }
    public string ProjectTitle { get; set; } = string.Empty;
    public Guid AcademicTrackId { get; set; }
    public string TrackName { get; set; } = string.Empty;
    public int PlanVersionNumber { get; set; }
    public decimal DeclaredMaxMarks { get; set; }
    public decimal PublishedMarksEarned { get; set; }
    public decimal ProvisionalMarksEarned { get; set; }
    public bool ResultsPublished { get; set; }
    public List<TeamJourneyMemberDto> Members { get; set; } = new();
    public List<TeamStageJourneyDto> Stages { get; set; } = new();
}

public class TeamJourneyMemberDto
{
    public Guid UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public bool IsLead { get; set; }
}

public class TeamStageJourneyDto
{
    public Guid StageConfigId { get; set; }
    public int OrderIndex { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public string StageType { get; set; } = "Documentation";
    public string EvaluatorType { get; set; } = "FacultyGuide";
    public bool IsGraded { get; set; }
    public decimal OriginalMaxMarks { get; set; }
    public decimal ApplicableMaxMarks { get; set; }
    public decimal EarnedMarks { get; set; }
    public decimal NormalizedMarks { get; set; }
    public decimal FinalMarks { get; set; }
    public string MarksStatus { get; set; } = "NotEvaluated";
    public string Status { get; set; } = "Locked";
    public bool IsUnlocked { get; set; }
    public List<string> LockReasons { get; set; } = new();
    public DateTime? StartDateUtc { get; set; }
    public DateTime? SubmissionDeadlineUtc { get; set; }
    public DateTime? EvaluationDateUtc { get; set; }
    public bool DownstreamReviewFlagged { get; set; }
    public bool CanCurrentUserScore { get; set; }
    public List<RequirementStatusDto> Requirements { get; set; } = new();
    public List<FlexibleGroupStatusDto> FlexibleGroups { get; set; } = new();
    public List<EvaluationStageRubricCriterionDto> RubricCriteria { get; set; } = new();
    public List<StageEvaluationRecordDto> EvaluationRecords { get; set; } = new();
    public EvaluationScheduleEntryDto? Schedule { get; set; }
}

public class RequirementStatusDto
{
    public EvaluationRequirementDto Requirement { get; set; } = new();
    public RequirementSubmissionDto? Submission { get; set; }
    public AdjustmentRequestDto? ActiveAdjustment { get; set; }
    public bool IsRemovedForTeam { get; set; }
    public bool IsCustomizedForTeam { get; set; }
    public decimal? OriginalMaxMarks { get; set; }
    public string? OverrideReason { get; set; }
}

public class RequirementOverrideInput
{
    public Guid RequirementId { get; set; }
    public bool IsRemoved { get; set; }
    public string? CustomTitle { get; set; }
    public decimal? CustomMaxMarks { get; set; }
}

public class CustomizeStageRequirementsRequest
{
    public List<RequirementOverrideInput> Overrides { get; set; } = new();
    public bool AutoRedistribute { get; set; } = true;
    public string? Reason { get; set; }
}

public class FlexibleGroupStatusDto
{
    public FlexibleRequirementGroupDto Group { get; set; } = new();
    public List<TeamArtifactSelectionDto> Selections { get; set; } = new();
    public int ApprovedCount { get; set; }
    public decimal EarnedMarks { get; set; }
    public bool IsCompleted { get; set; }
}

public class TeamArtifactSelectionDto
{
    public Guid Id { get; set; }
    public Guid FlexibleGroupId { get; set; }
    public string ArtifactKey { get; set; } = string.Empty;
    public string ArtifactLabel { get; set; } = string.Empty;
    public bool IsCustom { get; set; }
    public string? Justification { get; set; }
    public string ApprovalStatus { get; set; } = "Submitted";
    public string? ReviewerRemarks { get; set; }
    public RequirementSubmissionDto? Submission { get; set; }
}

public class RequirementSubmissionDto
{
    public Guid Id { get; set; }
    public Guid RequirementId { get; set; }
    public Guid? ArtifactSelectionId { get; set; }
    public int CurrentVersionNumber { get; set; }
    public string Status { get; set; } = "NotSubmitted";
    public decimal AwardedMarks { get; set; }
    public string SubmittedByName { get; set; } = string.Empty;
    public DateTime SubmittedAtUtc { get; set; }
    public string? ReviewedByName { get; set; }
    public string? ReviewedByRole { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
    public string? ReviewerRemarks { get; set; }
    public List<RequirementSubmissionVersionDto> Versions { get; set; } = new();
}

public class RequirementSubmissionVersionDto
{
    public Guid Id { get; set; }
    public int VersionNumber { get; set; }
    public string SubmissionKind { get; set; } = "File";
    public string? FileName { get; set; }
    public long? FileSizeBytes { get; set; }
    public string? ExternalUrl { get; set; }
    public string? TextContent { get; set; }
    public Guid? ReferencedDeliverableId { get; set; }
    public string SubmittedByName { get; set; } = string.Empty;
    public DateTime SubmittedAtUtc { get; set; }
    public string? Notes { get; set; }
}

public class AdjustmentRequestDto
{
    public Guid Id { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid RequirementId { get; set; }
    public string RequirementTitle { get; set; } = string.Empty;
    public string RequestType { get; set; } = "AlternativeSubmission";
    public string Status { get; set; } = "PendingReview";
    public string Reason { get; set; } = string.Empty;
    public string Justification { get; set; } = string.Empty;
    public string? ProposedAlternativeTitle { get; set; }
    public string? ProposedAlternativeDescription { get; set; }
    public bool RequiresAdminApproval { get; set; }
    public string RequestedByName { get; set; } = string.Empty;
    public DateTime RequestedAtUtc { get; set; }
    public string? GuideRemarks { get; set; }
    public string? AdminRemarks { get; set; }
}

public class StageEvaluationRecordDto
{
    public Guid Id { get; set; }
    public Guid? RubricCriterionId { get; set; }
    public Guid? StudentUserId { get; set; }
    public string? StudentName { get; set; }
    public string EvaluatorName { get; set; } = string.Empty;
    public string EvaluatorRole { get; set; } = string.Empty;
    public decimal Score { get; set; }
    public decimal MaxMarks { get; set; }
    public string? Remarks { get; set; }
    public string MarksStatus { get; set; } = "ProvisionallyAwarded";
    public DateTime EvaluatedAtUtc { get; set; }
}

public class EvaluationScheduleEntryDto
{
    public Guid Id { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid? ProjectTeamId { get; set; }
    public DateTime ScheduledDateUtc { get; set; }
    public string TimeSlot { get; set; } = string.Empty;
    public string VenueOrMeetingLink { get; set; } = string.Empty;
    public string? Instructions { get; set; }
    public DateTime? EvaluationDeadlineUtc { get; set; }
    public List<Guid> AssignedEvaluatorIds { get; set; } = new();
}

public class SelectArtifactsRequest
{
    public List<ArtifactSelectionInput> Selections { get; set; } = new();
}

public class ArtifactSelectionInput
{
    public string ArtifactKey { get; set; } = string.Empty;
    public string ArtifactLabel { get; set; } = string.Empty;
    public bool IsCustom { get; set; }
    public string? Justification { get; set; }
}

public class ReviewArtifactSelectionRequest
{
    public string Decision { get; set; } = "Approve"; // Approve | RequestChanges | Reject
    public string? Remarks { get; set; }
}

public class ReviewRequirementSubmissionRequest
{
    public string Decision { get; set; } = "Approve"; // Approve | RequestChanges | Reject
    public string? Remarks { get; set; }
    public decimal? AwardedMarks { get; set; }
}

public class CreateAdjustmentRequest
{
    public Guid StageConfigId { get; set; }
    public Guid RequirementId { get; set; }
    public string RequestType { get; set; } = "AlternativeSubmission"; // AlternativeSubmission | NaExemption
    public string Reason { get; set; } = string.Empty;
    public string Justification { get; set; } = string.Empty;
    public string? ProposedAlternativeTitle { get; set; }
    public string? ProposedAlternativeDescription { get; set; }
}

public class ReviewAdjustmentRequest
{
    public string Decision { get; set; } = "Approve"; // Approve | Recommend | RequestChanges | Reject
    public string? Remarks { get; set; }
}

public class SubmitStageEvaluationRequest
{
    public List<StageScoreInput> Scores { get; set; } = new();
    public string? Remarks { get; set; }
    public bool Finalize { get; set; }
    public bool Publish { get; set; }
}

public class StageScoreInput
{
    public Guid? RubricCriterionId { get; set; }
    public Guid? StudentUserId { get; set; }
    public decimal Score { get; set; }
    public string? Remarks { get; set; }
}

public class UpsertEvaluationScheduleRequest
{
    public Guid StageConfigId { get; set; }
    public Guid? ProjectTeamId { get; set; }
    public DateTime ScheduledDateUtc { get; set; }
    public string TimeSlot { get; set; } = string.Empty;
    public string VenueOrMeetingLink { get; set; } = string.Empty;
    public string? Instructions { get; set; }
    public DateTime? EvaluationDeadlineUtc { get; set; }
    public List<Guid> AssignedEvaluatorIds { get; set; } = new();
}

public class ReopenStageRequest
{
    public string Reason { get; set; } = string.Empty;
    public bool FlagDownstreamStages { get; set; } = true;
}

public class EvaluationAnalyticsOverviewDto
{
    public Guid AcademicTrackId { get; set; }
    public string TrackName { get; set; } = string.Empty;
    public int TotalParticipatingTeams { get; set; }
    public int TeamsAwaitingGuideApproval { get; set; }
    public int PendingSubmissionsCount { get; set; }
    public int PendingExemptionsCount { get; set; }
    public int OverdueRequirementsCount { get; set; }
    public int CompletedEvaluationsCount { get; set; }
    public bool ResultsPublished { get; set; }
    public List<StageReadinessSummaryDto> StageSummaries { get; set; } = new();
    public List<TeamProgressMatrixRowDto> Matrix { get; set; } = new();
}

public class StageReadinessSummaryDto
{
    public Guid StageConfigId { get; set; }
    public int OrderIndex { get; set; }
    public string StageTitle { get; set; } = string.Empty;
    public int UnlockedTeamsCount { get; set; }
    public int CompletedTeamsCount { get; set; }
}

public class TeamProgressMatrixRowDto
{
    public Guid TeamId { get; set; }
    public string TeamCode { get; set; } = string.Empty;
    public string? TeamName { get; set; }
    public string ProjectTitle { get; set; } = string.Empty;
    public string? GuideName { get; set; }
    public decimal TotalEarnedMarks { get; set; }
    public decimal DeclaredMaxMarks { get; set; }
    public List<TeamStageCellDto> Stages { get; set; } = new();
}

public class TeamStageCellDto
{
    public Guid StageConfigId { get; set; }
    public string StageTitle { get; set; } = string.Empty;
    public string Status { get; set; } = "Locked";
    public bool IsUnlocked { get; set; }
    public decimal FinalMarks { get; set; }
    public decimal MaxMarks { get; set; }
}

public class EvaluationAuditLogDto
{
    public Guid Id { get; set; }
    public string ActionType { get; set; } = string.Empty;
    public string ActingRole { get; set; } = string.Empty;
    public Guid ActingUserId { get; set; }
    public string? ActingUserName { get; set; }
    public int? PlanVersionNumber { get; set; }
    public Guid? ProjectTeamId { get; set; }
    public string? PreviousValueJson { get; set; }
    public string? NewValueJson { get; set; }
    public string? Reason { get; set; }
    public DateTime TimestampUtc { get; set; }
}
