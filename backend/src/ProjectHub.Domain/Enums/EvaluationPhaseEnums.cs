namespace ProjectHub.Domain.Enums;

public enum PhaseEvaluatorType
{
    FacultyGuide = 1,
    VivaPanel = 2
}

public enum CriterionScoringType
{
    Team = 1,
    Individual = 2
}

public enum PhaseSubmissionStatus
{
    Pending = 0,
    Submitted = 1,
    Approved = 2,
    RevisionRequested = 3
}
