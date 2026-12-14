using ProjectHub.Domain.Common;

namespace ProjectHub.Domain.Entities;

/// <summary>
/// Criterion-level score awarded to a team (StudentUserId == null) or individual student (StudentUserId != null)
/// for a specific TrackEvaluationPhase.
/// </summary>
public class TeamPhaseScore : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid PhaseId { get; set; }
    public Guid CriterionId { get; set; }
    public Guid? StudentUserId { get; set; }

    public Guid EvaluatorUserId { get; set; }
    public decimal Score { get; set; }
    public string? Remarks { get; set; }
    public bool IsLocked { get; set; } = true;
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;

    public ProjectTeam? ProjectTeam { get; set; }
    public TrackEvaluationPhase? Phase { get; set; }
    public TrackEvaluationCriterion? Criterion { get; set; }
    public UserAccount? StudentUser { get; set; }
    public UserAccount? EvaluatorUser { get; set; }
}
