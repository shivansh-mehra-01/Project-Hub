using ProjectHub.Domain.Common;
using ProjectHub.Domain.Enums;

namespace ProjectHub.Domain.Entities;

/// <summary>
/// Dynamic evaluation phase configured on an AcademicTrack (e.g. Evaluation 1, Mid-Term Demo, Final Viva).
/// </summary>
public class TrackEvaluationPhase : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid AcademicTrackId { get; set; }

    public int OrderIndex { get; set; } = 1;
    public string Name { get; set; } = string.Empty;
    public PhaseEvaluatorType EvaluatorType { get; set; } = PhaseEvaluatorType.FacultyGuide;

    public bool IsGraded { get; set; } = true;
    public bool RequiresDeliverable { get; set; } = false;
    public string? DeliverableLabel { get; set; }
    public string AllowedFileTypes { get; set; } = "pdf,ppt,pptx";
    public string? DeliverablesJson { get; set; }
    public DateTime? StartDateUtc { get; set; }
    public DateTime? DueDateUtc { get; set; }

    public AcademicTrack? AcademicTrack { get; set; }
    public ICollection<TrackEvaluationCriterion> Criteria { get; set; } = new List<TrackEvaluationCriterion>();
}
