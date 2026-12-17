namespace ProjectHub.Application.Common.Models;

public class EvaluationCriterionDto
{
    public Guid? Id { get; set; }
    public int OrderIndex { get; set; }
    public string Title { get; set; } = string.Empty;
    public decimal MaxMarks { get; set; }
    public string ScoringType { get; set; } = "Team"; // "Team" | "Individual"
}

public class StageDeliverableItemDto
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Title { get; set; } = string.Empty;
    public string Kind { get; set; } = "File"; // "File" | "Link"
    public string AllowedFormats { get; set; } = "pdf";
    public bool IsRequired { get; set; } = true;
}

public class EvaluationPhaseDto
{
    public Guid? Id { get; set; }
    public int OrderIndex { get; set; }
    public string Name { get; set; } = string.Empty;
    public string EvaluatorType { get; set; } = "FacultyGuide"; // "FacultyGuide" | "VivaPanel"
    public bool IsGraded { get; set; } = true;
    public bool RequiresDeliverable { get; set; }
    public string? DeliverableLabel { get; set; }
    public string AllowedFileTypes { get; set; } = "pdf,ppt,pptx";
    public List<StageDeliverableItemDto> Deliverables { get; set; } = new();
    public DateTime? StartDateUtc { get; set; }
    public DateTime? DueDateUtc { get; set; }
    public decimal MaxMarks { get; set; }
    public List<EvaluationCriterionDto> Criteria { get; set; } = new();
}

public class TrackEvaluationPlanDto
{
    public Guid AcademicTrackId { get; set; }
    public string TrackName { get; set; } = string.Empty;
    public decimal TotalMarks { get; set; }
    public bool ResultsPublished { get; set; }
    public DateTime? ResultsPublishedAtUtc { get; set; }
    public List<EvaluationPhaseDto> Phases { get; set; } = new();
}

public class SaveTrackEvaluationPlanRequest
{
    public List<EvaluationPhaseDto> Phases { get; set; } = new();
}

public class SubmittedLinkItemDto
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Url { get; set; } = string.Empty;
}

public class SubmitPhaseLinksRequest
{
    public List<SubmittedLinkItemDto> Links { get; set; } = new();
}

public class TeamPhaseSubmissionDto
{
    public Guid Id { get; set; }
    public Guid PhaseId { get; set; }
    public string FileName { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; }
    public List<SubmittedLinkItemDto> Links { get; set; } = new();
    public string Status { get; set; } = "Pending";
    public string? ReviewerRemarks { get; set; }
    public string SubmittedByName { get; set; } = string.Empty;
    public DateTime SubmittedAtUtc { get; set; }
    public string? ReviewedByName { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
}

public class TeamPhaseScoreDto
{
    public Guid CriterionId { get; set; }
    public Guid? StudentUserId { get; set; }
    public string? StudentName { get; set; }
    public decimal Score { get; set; }
    public string? Remarks { get; set; }
    public string EvaluatorName { get; set; } = string.Empty;
    public bool IsLocked { get; set; }
    public DateTime SubmittedAtUtc { get; set; }
}

public class TeamPhaseStatusDto
{
    public Guid PhaseId { get; set; }
    public int OrderIndex { get; set; }
    public string Name { get; set; } = string.Empty;
    public string EvaluatorType { get; set; } = "FacultyGuide";
    public bool IsGraded { get; set; } = true;
    public bool RequiresDeliverable { get; set; }
    public string? DeliverableLabel { get; set; }
    public string AllowedFileTypes { get; set; } = "pdf,ppt,pptx";
    public List<StageDeliverableItemDto> Deliverables { get; set; } = new();
    public DateTime? StartDateUtc { get; set; }
    public DateTime? DueDateUtc { get; set; }
    public decimal MaxMarks { get; set; }
    public List<EvaluationCriterionDto> Criteria { get; set; } = new();
    public TeamPhaseSubmissionDto? Submission { get; set; }
    public List<TeamPhaseScoreDto> Scores { get; set; } = new();
    public bool IsPhaseLocked { get; set; }
    public bool CanCurrentUserScore { get; set; }
    public decimal TotalAwarded { get; set; }
}

public class ReviewPhaseSubmissionRequest
{
    public bool Approve { get; set; }
    public string? Remarks { get; set; }
}

public class ScoreEntryInput
{
    public Guid CriterionId { get; set; }
    public Guid? StudentUserId { get; set; }
    public decimal Score { get; set; }
}

public class SubmitPhaseScoresRequest
{
    public List<ScoreEntryInput> Scores { get; set; } = new();
    public string? Remarks { get; set; }
    public bool LockScores { get; set; } = true;
}

public class BatchTeamProgressDto
{
    public Guid TeamId { get; set; }
    public string TeamCode { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string? GuideName { get; set; }
    public int MemberCount { get; set; }
    public int VerifiedLogsCount { get; set; }
    public int ApprovedSubmissionsCount { get; set; }
    public int RequiredSubmissionsCount { get; set; }
    public int CompletedEvaluationsCount { get; set; }
    public int TotalPhasesCount { get; set; }
}

public class StudentPhaseResultRowDto
{
    public Guid TeamId { get; set; }
    public string TeamCode { get; set; } = string.Empty;
    public string ProjectTitle { get; set; } = string.Empty;
    public Guid StudentUserId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string EnrollmentCode { get; set; } = string.Empty;
    public Dictionary<Guid, decimal> PhaseScores { get; set; } = new();
    public decimal TotalScore { get; set; }
    public decimal MaxTotalScore { get; set; }
    public string Grade { get; set; } = "N/A";
    public bool IsPassed { get; set; }
    public bool IsEvaluationComplete { get; set; }
}

public class DynamicTrackResultsDto
{
    public Guid AcademicTrackId { get; set; }
    public string TrackName { get; set; } = string.Empty;
    public bool ResultsPublished { get; set; }
    public DateTime? ResultsPublishedAtUtc { get; set; }
    public int PendingTeamsCount { get; set; }
    public List<EvaluationPhaseDto> Phases { get; set; } = new();
    public List<StudentPhaseResultRowDto> Rows { get; set; } = new();
}
