namespace ProjectHub.Domain.Enums;

public enum EvaluationPlanStatus
{
    Draft = 0,
    Published = 1,
    Archived = 2
}

public enum EvaluationStageType
{
    Documentation = 1,
    Submission = 2,
    Development = 3,
    ProgressReview = 4,
    Presentation = 5,
    Demonstration = 6,
    Viva = 7,
    FinalEvaluation = 8,
    Custom = 9
}

public enum StageProgressStatus
{
    Locked = 0,
    Available = 1,
    InProgress = 2,
    AwaitingReview = 3,
    ChangesRequested = 4,
    ReadyForEvaluation = 5,
    Evaluated = 6,
    Completed = 7
}

public enum RequirementType
{
    Document = 1,
    TechnicalArtifact = 2,
    Presentation = 3,
    Repository = 4,
    DemoVideo = 5,
    Report = 6,
    Viva = 7,
    Custom = 8
}

public enum RequirementEvaluationMethod
{
    FixedAfterApproval = 1,
    ManualMarks = 2,
    RubricBased = 3,
    UngradedApproval = 4,
    FlexibleGroup = 5,
    ExemptionNormalized = 6
}

public enum RequirementSubmissionStatus
{
    NotSubmitted = 0,
    Submitted = 1,
    UnderReview = 2,
    ChangesRequested = 3,
    Approved = 4,
    Rejected = 5,
    Exempted = 6
}

public enum AdjustmentRequestType
{
    AlternativeSubmission = 1,
    NaExemption = 2
}

public enum AdjustmentRequestStatus
{
    PendingReview = 0,
    UnderReview = 1,
    ChangesRequested = 2,
    Approved = 3,
    Rejected = 4
}

public enum ExemptionMarkingPolicy
{
    EquivalentAlternative = 1,
    GroupRedistribution = 2,
    ProportionalNormalization = 3
}

public enum MarksStatus
{
    NotEvaluated = 0,
    ProvisionallyAwarded = 1,
    Finalized = 2,
    Published = 3
}

public enum EvaluationReviewerRole
{
    FacultyGuide = 1,
    HodOrCoordinator = 2,
    VivaPanel = 3,
    AssignedEvaluator = 4
}

public enum DependencyType
{
    PreviousStageCompleted = 1,
    SpecificRequirementApproved = 2,
    FlexibleGroupCompleted = 3,
    GuideApproval = 4,
    EvaluationCompleted = 5,
    DateAvailability = 6,
    AdminApproval = 7,
    MinimumMarks = 8,
    PrerequisiteStageCompleted = 9
}

public enum LateSubmissionPolicy
{
    AllowWithPenalty = 1,
    AllowNoPenalty = 2,
    BlockAfterDeadline = 3
}

public enum MultiEvaluatorAggregationPolicy
{
    Average = 1,
    Highest = 2,
    AdminOverride = 3
}
