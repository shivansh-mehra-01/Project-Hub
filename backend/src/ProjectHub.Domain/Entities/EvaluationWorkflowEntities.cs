using ProjectHub.Domain.Common;
using ProjectHub.Domain.Enums;

namespace ProjectHub.Domain.Entities;

public class EvaluationPlan : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid DepartmentId { get; set; }
    public Guid AcademicTrackId { get; set; }
    public Guid? SemesterTermId { get; set; }

    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string TemplateKey { get; set; } = "engineering-default";
    public EvaluationPlanStatus Status { get; set; } = EvaluationPlanStatus.Draft;
    public int CurrentVersionNumber { get; set; } = 1;
    public Guid? PublishedVersionId { get; set; }
    public decimal DeclaredMaxMarks { get; set; } = 100m;
    public string RoundingPolicy { get; set; } = "TwoDecimals";

    public new Guid CreatedByUserId { get; set; }
    public string CreatedByRole { get; set; } = string.Empty;
    public Guid? LastModifiedByUserId { get; set; }
    public string? LastModifiedByRole { get; set; }

    public Department? Department { get; set; }
    public AcademicTrack? AcademicTrack { get; set; }
    public ICollection<EvaluationPlanVersion> Versions { get; set; } = new List<EvaluationPlanVersion>();
}

public class EvaluationPlanVersion : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid EvaluationPlanId { get; set; }
    public int VersionNumber { get; set; } = 1;
    public EvaluationPlanStatus Status { get; set; } = EvaluationPlanStatus.Draft;
    public string? ChangeSummary { get; set; }
    public string? ImpactSummaryJson { get; set; }
    public string? SnapshotJson { get; set; }
    public DateTime? PublishedAtUtc { get; set; }
    public Guid? PublishedByUserId { get; set; }
    public string? PublishedByRole { get; set; }
    public new Guid CreatedByUserId { get; set; }
    public string CreatedByRole { get; set; } = string.Empty;

    public EvaluationPlan? EvaluationPlan { get; set; }
    public ICollection<EvaluationStageConfig> Stages { get; set; } = new List<EvaluationStageConfig>();
    public ICollection<StageDependency> Dependencies { get; set; } = new List<StageDependency>();
}

public class EvaluationStageConfig : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid EvaluationPlanVersionId { get; set; }
    public Guid? TrackEvaluationPhaseId { get; set; }

    public int OrderIndex { get; set; } = 1;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public EvaluationStageType StageType { get; set; } = EvaluationStageType.Documentation;
    public PhaseEvaluatorType EvaluatorType { get; set; } = PhaseEvaluatorType.FacultyGuide;
    public EvaluationReviewerRole ReviewerRole { get; set; } = EvaluationReviewerRole.FacultyGuide;

    public bool IsGraded { get; set; } = true;
    public decimal MaxMarks { get; set; }
    public string AssessmentScope { get; set; } = "Team"; // Team | Individual | Hybrid
    public int? ImplementationTargetPct { get; set; }

    public DateTime? StartDateUtc { get; set; }
    public DateTime? SubmissionDeadlineUtc { get; set; }
    public DateTime? EvaluationDateUtc { get; set; }

    public LateSubmissionPolicy LateSubmissionPolicy { get; set; } = LateSubmissionPolicy.AllowNoPenalty;
    public bool AllowResubmission { get; set; } = true;
    public bool AllowReopening { get; set; } = true;
    public ExemptionMarkingPolicy ExemptionPolicy { get; set; } = ExemptionMarkingPolicy.EquivalentAlternative;
    public MultiEvaluatorAggregationPolicy MultiEvaluatorPolicy { get; set; } = MultiEvaluatorAggregationPolicy.Average;

    public EvaluationPlanVersion? PlanVersion { get; set; }
    public ICollection<EvaluationRequirement> Requirements { get; set; } = new List<EvaluationRequirement>();
    public ICollection<FlexibleRequirementGroup> FlexibleGroups { get; set; } = new List<FlexibleRequirementGroup>();
    public ICollection<EvaluationStageRubricCriterion> RubricCriteria { get; set; } = new List<EvaluationStageRubricCriterion>();
}

public class StageDependency : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid EvaluationPlanVersionId { get; set; }
    public Guid StageConfigId { get; set; }

    public DependencyType DependencyType { get; set; } = DependencyType.PreviousStageCompleted;
    public Guid? PrerequisiteStageConfigId { get; set; }
    public Guid? PrerequisiteRequirementId { get; set; }
    public Guid? PrerequisiteGroupId { get; set; }
    public decimal? MinimumMarks { get; set; }
    public DateTime? UnlockDateUtc { get; set; }
    public bool IsBlocking { get; set; } = true;
    public string? Description { get; set; }

    public EvaluationPlanVersion? PlanVersion { get; set; }
    public EvaluationStageConfig? StageConfig { get; set; }
}

public class FlexibleRequirementGroup : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageConfigId { get; set; }

    public string Name { get; set; } = "Technical Design Artifacts";
    public string? Description { get; set; }
    public decimal MaxMarks { get; set; } = 4m;
    public int MinRequiredSelections { get; set; } = 4;
    public int MaxAllowedSelections { get; set; } = 6;
    public decimal MarksPerArtifact { get; set; } = 1m;
    public string AvailableOptionsJson { get; set; } = "[]";
    public bool AllowCustomArtifacts { get; set; } = true;
    public bool AllowAlternatives { get; set; } = true;
    public bool AllowExemptions { get; set; } = true;
    public bool RequireSelectionApproval { get; set; } = true;
    public bool BlocksNextStage { get; set; } = true;
    public EvaluationReviewerRole ReviewerRole { get; set; } = EvaluationReviewerRole.FacultyGuide;
    public RequirementEvaluationMethod EvaluationMethod { get; set; } = RequirementEvaluationMethod.FlexibleGroup;

    public EvaluationStageConfig? StageConfig { get; set; }
}

public class EvaluationRequirement : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid? FlexibleGroupId { get; set; }

    public int OrderIndex { get; set; } = 1;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public RequirementType RequirementType { get; set; } = RequirementType.Document;
    public RequirementEvaluationMethod EvaluationMethod { get; set; } = RequirementEvaluationMethod.FixedAfterApproval;
    public decimal MaxMarks { get; set; }
    public bool IsMandatory { get; set; } = true;
    public bool BlocksNextStage { get; set; } = true;
    public string? ConditionalApplicabilityRule { get; set; }

    public string AllowedFormats { get; set; } = "pdf,docx";
    public long MaxFileSizeBytes { get; set; } = 25 * 1024 * 1024;
    public int MaxFileCount { get; set; } = 1;
    public bool AllowFileSubmission { get; set; } = true;
    public bool AllowUrlSubmission { get; set; } = false;
    public bool AllowTextSubmission { get; set; } = false;
    public bool AllowExistingDeliverableRef { get; set; } = false;

    public EvaluationReviewerRole ReviewerRole { get; set; } = EvaluationReviewerRole.FacultyGuide;
    public EvaluationReviewerRole EvaluatorRole { get; set; } = EvaluationReviewerRole.FacultyGuide;
    public string AssessmentScope { get; set; } = "Team";
    public DateTime? OpeningDateUtc { get; set; }
    public DateTime? DeadlineUtc { get; set; }
    public bool AllowResubmission { get; set; } = true;
    public bool AllowAlternativeSubmission { get; set; } = true;
    public bool AllowExemption { get; set; } = true;

    public EvaluationStageConfig? StageConfig { get; set; }
    public FlexibleRequirementGroup? FlexibleGroup { get; set; }
}

public class EvaluationStageRubricCriterion : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageConfigId { get; set; }
    public int OrderIndex { get; set; } = 1;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal MaxMarks { get; set; }
    public CriterionScoringType ScoringType { get; set; } = CriterionScoringType.Team;

    public EvaluationStageConfig? StageConfig { get; set; }
}

public class TeamStageProgress : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid EvaluationPlanVersionId { get; set; }
    public Guid StageConfigId { get; set; }

    public StageProgressStatus Status { get; set; } = StageProgressStatus.Locked;
    public bool IsUnlocked { get; set; } = false;
    public string LockReasonsJson { get; set; } = "[]";

    public decimal OriginalMaxMarks { get; set; }
    public decimal ApplicableMaxMarks { get; set; }
    public decimal EarnedMarks { get; set; }
    public decimal NormalizedMarks { get; set; }
    public decimal FinalMarks { get; set; }
    public MarksStatus MarksStatus { get; set; } = MarksStatus.NotEvaluated;

    public DateTime? UnlockedAtUtc { get; set; }
    public DateTime? EvaluatedAtUtc { get; set; }
    public DateTime? FinalizedAtUtc { get; set; }
    public DateTime? PublishedAtUtc { get; set; }
    public DateTime? ReopenedAtUtc { get; set; }
    public bool DownstreamReviewFlagged { get; set; } = false;

    public ProjectTeam? ProjectTeam { get; set; }
    public EvaluationStageConfig? StageConfig { get; set; }
}

public class TeamArtifactSelection : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid FlexibleGroupId { get; set; }

    public string ArtifactKey { get; set; } = string.Empty;
    public string ArtifactLabel { get; set; } = string.Empty;
    public bool IsCustom { get; set; } = false;
    public string? Justification { get; set; }
    public RequirementSubmissionStatus ApprovalStatus { get; set; } = RequirementSubmissionStatus.Submitted;
    public Guid? ReviewedByUserId { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
    public string? ReviewerRemarks { get; set; }

    public ProjectTeam? ProjectTeam { get; set; }
    public FlexibleRequirementGroup? FlexibleGroup { get; set; }
}

public class RequirementSubmission : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid RequirementId { get; set; }
    public Guid? ArtifactSelectionId { get; set; }

    public int CurrentVersionNumber { get; set; } = 1;
    public RequirementSubmissionStatus Status { get; set; } = RequirementSubmissionStatus.Submitted;
    public decimal AwardedMarks { get; set; }
    public DateTime? MarksAwardedAtUtc { get; set; }
    public Guid? MarksAwardedByApprovalId { get; set; }

    public Guid SubmittedByUserId { get; set; }
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;
    public Guid? ReviewedByUserId { get; set; }
    public string? ReviewedByRole { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
    public string? ReviewerRemarks { get; set; }

    public ProjectTeam? ProjectTeam { get; set; }
    public EvaluationStageConfig? StageConfig { get; set; }
    public EvaluationRequirement? Requirement { get; set; }
    public UserAccount? SubmittedByUser { get; set; }
    public UserAccount? ReviewedByUser { get; set; }
    public ICollection<RequirementSubmissionVersion> Versions { get; set; } = new List<RequirementSubmissionVersion>();
}

public class RequirementSubmissionVersion : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid RequirementSubmissionId { get; set; }
    public int VersionNumber { get; set; } = 1;
    public string SubmissionKind { get; set; } = "File"; // File | Url | Text | ExistingDeliverable
    public string? StorageKey { get; set; }
    public string? FileName { get; set; }
    public string? ContentType { get; set; }
    public long? FileSizeBytes { get; set; }
    public string? ExternalUrl { get; set; }
    public string? TextContent { get; set; }
    public Guid? ReferencedDeliverableId { get; set; }
    public Guid SubmittedByUserId { get; set; }
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;
    public string? Notes { get; set; }

    public RequirementSubmission? RequirementSubmission { get; set; }
    public UserAccount? SubmittedByUser { get; set; }
}

public class EvaluationAdjustmentRequest : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid RequirementId { get; set; }

    public AdjustmentRequestType RequestType { get; set; } = AdjustmentRequestType.AlternativeSubmission;
    public AdjustmentRequestStatus Status { get; set; } = AdjustmentRequestStatus.PendingReview;
    public string Reason { get; set; } = string.Empty;
    public string Justification { get; set; } = string.Empty;
    public string? ProposedAlternativeTitle { get; set; }
    public string? ProposedAlternativeDescription { get; set; }
    public string? SupportingEvidenceStorageKey { get; set; }
    public string? SupportingEvidenceFileName { get; set; }
    public bool RequiresAdminApproval { get; set; } = false;

    public Guid RequestedByUserId { get; set; }
    public DateTime RequestedAtUtc { get; set; } = DateTime.UtcNow;
    public Guid? GuideReviewedByUserId { get; set; }
    public DateTime? GuideReviewedAtUtc { get; set; }
    public string? GuideRemarks { get; set; }
    public Guid? AdminReviewedByUserId { get; set; }
    public string? AdminReviewedByRole { get; set; }
    public DateTime? AdminReviewedAtUtc { get; set; }
    public string? AdminRemarks { get; set; }

    public ProjectTeam? ProjectTeam { get; set; }
    public EvaluationStageConfig? StageConfig { get; set; }
    public EvaluationRequirement? Requirement { get; set; }
    public UserAccount? RequestedByUser { get; set; }
}

public class TeamStageEvaluationRecord : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid? RubricCriterionId { get; set; }
    public Guid? StudentUserId { get; set; }

    public Guid EvaluatorUserId { get; set; }
    public string EvaluatorRole { get; set; } = string.Empty;
    public decimal Score { get; set; }
    public decimal MaxMarks { get; set; }
    public string? Remarks { get; set; }
    public MarksStatus MarksStatus { get; set; } = MarksStatus.ProvisionallyAwarded;
    public DateTime EvaluatedAtUtc { get; set; } = DateTime.UtcNow;
    public Guid? FinalizedByUserId { get; set; }
    public DateTime? FinalizedAtUtc { get; set; }

    public ProjectTeam? ProjectTeam { get; set; }
    public EvaluationStageConfig? StageConfig { get; set; }
    public EvaluationStageRubricCriterion? RubricCriterion { get; set; }
    public UserAccount? StudentUser { get; set; }
    public UserAccount? EvaluatorUser { get; set; }
}

public class EvaluationScheduleEntry : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid AcademicTrackId { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid? ProjectTeamId { get; set; }

    public DateTime ScheduledDateUtc { get; set; }
    public string TimeSlot { get; set; } = string.Empty;
    public string VenueOrMeetingLink { get; set; } = string.Empty;
    public string? Instructions { get; set; }
    public DateTime? EvaluationDeadlineUtc { get; set; }
    public string AssignedEvaluatorIdsJson { get; set; } = "[]";
    public new Guid CreatedByUserId { get; set; }
    public string CreatedByRole { get; set; } = string.Empty;

    public AcademicTrack? AcademicTrack { get; set; }
    public EvaluationStageConfig? StageConfig { get; set; }
    public ProjectTeam? ProjectTeam { get; set; }
}

public class EvaluationAuditLog : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid? DepartmentId { get; set; }
    public Guid? AcademicTrackId { get; set; }
    public Guid? EvaluationPlanId { get; set; }
    public int? PlanVersionNumber { get; set; }
    public Guid? ProjectTeamId { get; set; }
    public Guid? StudentUserId { get; set; }
    public Guid? StageConfigId { get; set; }
    public Guid? RequirementId { get; set; }

    public string ActionType { get; set; } = string.Empty;
    public Guid ActingUserId { get; set; }
    public string ActingRole { get; set; } = string.Empty;
    public string? PreviousValueJson { get; set; }
    public string? NewValueJson { get; set; }
    public string? Reason { get; set; }
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
}

public class TeamRequirementOverride : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid StageConfigId { get; set; }
    public Guid RequirementId { get; set; }

    public bool IsRemoved { get; set; }
    public string? CustomTitle { get; set; }
    public decimal? CustomMaxMarks { get; set; }
    public string? Reason { get; set; }

    public Guid UpdatedByUserId { get; set; }
    public string UpdatedByRole { get; set; } = string.Empty;
    public new DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ProjectTeam? ProjectTeam { get; set; }
    public EvaluationStageConfig? StageConfig { get; set; }
    public EvaluationRequirement? Requirement { get; set; }
}
