using ProjectHub.Domain.Common;
using ProjectHub.Domain.Enums;

namespace ProjectHub.Domain.Entities;

/// <summary>
/// Sub-point / grading criterion inside a TrackEvaluationPhase.
/// </summary>
public class TrackEvaluationCriterion : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid PhaseId { get; set; }

    public int OrderIndex { get; set; } = 1;
    public string Title { get; set; } = string.Empty;
    public decimal MaxMarks { get; set; } = 10;
    public CriterionScoringType ScoringType { get; set; } = CriterionScoringType.Team;

    public TrackEvaluationPhase? Phase { get; set; }
}
