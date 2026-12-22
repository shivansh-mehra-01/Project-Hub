using ProjectHub.Domain.Common;
using ProjectHub.Domain.Enums;

namespace ProjectHub.Domain.Entities;

public class EvalPlan : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid AcademicTrackId { get; set; }
    public string Title { get; set; } = string.Empty;
    public decimal TotalMaxMarks { get; set; } = 100;
    public EvalPlanStatus Status { get; set; } = EvalPlanStatus.Draft;
    public DateTime? PublishedAtUtc { get; set; }
    public Guid? PublishedByUserId { get; set; }

    public ICollection<EvalStage> Stages { get; set; } = new List<EvalStage>();
}

public class EvalStage : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid PlanId { get; set; }
    public string Title { get; set; } = string.Empty;
    public int OrderIndex { get; set; }
    public decimal MaxMarks { get; set; }
    public EvalMarkedBy MarkedBy { get; set; } = EvalMarkedBy.Any;
    public DateTime StartDateUtc { get; set; }
    public DateTime DueDateUtc { get; set; }
    public string? Instructions { get; set; }

    public EvalPlan Plan { get; set; } = null!;
    public ICollection<EvalItem> Items { get; set; } = new List<EvalItem>();
    public ICollection<EvalSubmissionSlot> SubmissionSlots { get; set; } = new List<EvalSubmissionSlot>();
}

public class EvalSubmissionSlot : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageId { get; set; }
    public string Label { get; set; } = string.Empty;
    public EvalSubmissionType SlotType { get; set; } = EvalSubmissionType.File;
    public int OrderIndex { get; set; }

    public EvalStage Stage { get; set; } = null!;
}

public class EvalItem : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageId { get; set; }
    public string Title { get; set; } = string.Empty;
    public int OrderIndex { get; set; }
    public decimal MaxMarks { get; set; }
    public EvalScope Scope { get; set; } = EvalScope.Team;

    public EvalStage Stage { get; set; } = null!;
}

public class EvalSubmission : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageId { get; set; }
    public Guid? SubmissionSlotId { get; set; }
    public Guid TeamId { get; set; }
    public string? StorageKey { get; set; }
    public string? FileName { get; set; }
    public string? ContentType { get; set; }
    public long? FileSizeBytes { get; set; }
    public string? ExternalUrl { get; set; }
    public string? StudentNote { get; set; }
    public EvalSubmissionStatus Status { get; set; } = EvalSubmissionStatus.Pending;
    public string? ReviewFeedback { get; set; }
    public Guid? ReviewedByUserId { get; set; }
    public string? ReviewedByName { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
    public Guid SubmittedByUserId { get; set; }
    public string? SubmittedByName { get; set; }
    public DateTime SubmittedAtUtc { get; set; } = DateTime.UtcNow;
}

public class EvalScore : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageId { get; set; }
    public Guid? ItemId { get; set; }
    public Guid TeamId { get; set; }
    public Guid? StudentId { get; set; }
    public decimal? Marks { get; set; }
    public bool IsAbsent { get; set; }
    public string? Remarks { get; set; }
    public EvalScoreStatus Status { get; set; } = EvalScoreStatus.Draft;
    public Guid UpdatedByUserId { get; set; }
    public string? UpdatedByName { get; set; }
    public DateTime? LockedAtUtc { get; set; }
    public Guid? LockedByUserId { get; set; }
}

public class EvalScoreAudit : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid StageId { get; set; }
    public Guid TeamId { get; set; }
    public Guid? ItemId { get; set; }
    public Guid? StudentId { get; set; }
    public string Action { get; set; } = string.Empty;
    public decimal? OldMarks { get; set; }
    public decimal? NewMarks { get; set; }
    public string? Reason { get; set; }
    public Guid ActorUserId { get; set; }
    public string ActorName { get; set; } = string.Empty;
    public DateTime OccurredAtUtc { get; set; } = DateTime.UtcNow;
}
