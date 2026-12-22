using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectHub.Domain.Entities;

namespace ProjectHub.Infrastructure.Persistence.Configurations;

public class EvalPlanConfiguration : IEntityTypeConfiguration<EvalPlan>
{
    public void Configure(EntityTypeBuilder<EvalPlan> builder)
    {
        builder.ToTable("EvalPlans");
        builder.HasKey(p => p.Id);
        builder.Property(p => p.Title).HasMaxLength(200).IsRequired();
        builder.Property(p => p.TotalMaxMarks).HasPrecision(7, 2);
        builder.Property(p => p.Status).HasConversion<string>().HasMaxLength(32);

        builder.HasIndex(p => new { p.CollegeId, p.AcademicTrackId })
            .IsUnique()
            .HasFilter("\"IsDeleted\" = false");

        builder.HasMany(p => p.Stages)
            .WithOne(s => s.Plan)
            .HasForeignKey(s => s.PlanId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class EvalStageConfiguration : IEntityTypeConfiguration<EvalStage>
{
    public void Configure(EntityTypeBuilder<EvalStage> builder)
    {
        builder.ToTable("EvalStages");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.Title).HasMaxLength(200).IsRequired();
        builder.Property(s => s.MaxMarks).HasPrecision(7, 2);
        builder.Property(s => s.MarkedBy).HasConversion<string>().HasMaxLength(32);
        builder.Property(s => s.Instructions).HasMaxLength(1500);

        builder.HasIndex(s => new { s.CollegeId, s.PlanId, s.OrderIndex });

        builder.HasMany(s => s.Items)
            .WithOne(i => i.Stage)
            .HasForeignKey(i => i.StageId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(s => s.SubmissionSlots)
            .WithOne(sl => sl.Stage)
            .HasForeignKey(sl => sl.StageId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class EvalSubmissionSlotConfiguration : IEntityTypeConfiguration<EvalSubmissionSlot>
{
    public void Configure(EntityTypeBuilder<EvalSubmissionSlot> builder)
    {
        builder.ToTable("EvalSubmissionSlots");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.Label).HasMaxLength(200).IsRequired();
        builder.Property(s => s.SlotType).HasConversion<string>().HasMaxLength(32);

        builder.HasIndex(s => new { s.CollegeId, s.StageId, s.OrderIndex });
    }
}

public class EvalItemConfiguration : IEntityTypeConfiguration<EvalItem>
{
    public void Configure(EntityTypeBuilder<EvalItem> builder)
    {
        builder.ToTable("EvalItems");
        builder.HasKey(i => i.Id);
        builder.Property(i => i.Title).HasMaxLength(200).IsRequired();
        builder.Property(i => i.MaxMarks).HasPrecision(7, 2);
        builder.Property(i => i.Scope).HasConversion<string>().HasMaxLength(32);

        builder.HasIndex(i => new { i.CollegeId, i.StageId, i.OrderIndex });
    }
}

public class EvalSubmissionConfiguration : IEntityTypeConfiguration<EvalSubmission>
{
    public void Configure(EntityTypeBuilder<EvalSubmission> builder)
    {
        builder.ToTable("EvalSubmissions");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.StorageKey).HasMaxLength(500);
        builder.Property(s => s.FileName).HasMaxLength(300);
        builder.Property(s => s.ContentType).HasMaxLength(150);
        builder.Property(s => s.ExternalUrl).HasMaxLength(1000);
        builder.Property(s => s.StudentNote).HasMaxLength(1000);
        builder.Property(s => s.Status).HasConversion<string>().HasMaxLength(32);
        builder.Property(s => s.ReviewFeedback).HasMaxLength(1500);
        builder.Property(s => s.ReviewedByName).HasMaxLength(150);
        builder.Property(s => s.SubmittedByName).HasMaxLength(150);

        builder.HasIndex(s => new { s.CollegeId, s.StageId, s.TeamId, s.SubmissionSlotId })
            .IsUnique()
            .HasFilter("\"IsDeleted\" = false");
    }
}

public class EvalScoreConfiguration : IEntityTypeConfiguration<EvalScore>
{
    public void Configure(EntityTypeBuilder<EvalScore> builder)
    {
        builder.ToTable("EvalScores");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.Marks).HasPrecision(7, 2);
        builder.Property(s => s.Remarks).HasMaxLength(1000);
        builder.Property(s => s.Status).HasConversion<string>().HasMaxLength(32);
        builder.Property(s => s.UpdatedByName).HasMaxLength(150);

        builder.HasIndex(s => new { s.CollegeId, s.StageId, s.TeamId });
    }
}

public class EvalScoreAuditConfiguration : IEntityTypeConfiguration<EvalScoreAudit>
{
    public void Configure(EntityTypeBuilder<EvalScoreAudit> builder)
    {
        builder.ToTable("EvalScoreAudits");
        builder.HasKey(a => a.Id);
        builder.Property(a => a.Action).HasMaxLength(64).IsRequired();
        builder.Property(a => a.OldMarks).HasPrecision(7, 2);
        builder.Property(a => a.NewMarks).HasPrecision(7, 2);
        builder.Property(a => a.Reason).HasMaxLength(1000);
        builder.Property(a => a.ActorName).HasMaxLength(150).IsRequired();

        builder.HasIndex(a => new { a.CollegeId, a.TeamId, a.StageId, a.OccurredAtUtc });
    }
}
