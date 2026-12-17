using ProjectHub.Domain.Common;
using ProjectHub.Domain.Enums;

namespace ProjectHub.Domain.Entities;

/// <summary>
/// Deliverable file submitted by a team for a specific TrackEvaluationPhase.
/// </summary>
public class TeamPhaseSubmission : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid PhaseId { get; set; }

    public string StorageKey { get; set; } = string.Empty;
    public string FileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/pdf";
    public long FileSizeBytes { get; set; }
    public string? LinksJson { get; set; }

    public PhaseSubmissionStatus Status { get; set; } = PhaseSubmissionStatus.Submitted;
    public string? ReviewerRemarks { get; set; }

    public Guid SubmittedByUserId { get; set; }
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;
    public Guid? ReviewedByUserId { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }

    public ProjectTeam? ProjectTeam { get; set; }
    public TrackEvaluationPhase? Phase { get; set; }
    public UserAccount? SubmittedByUser { get; set; }
    public UserAccount? ReviewedByUser { get; set; }
}
