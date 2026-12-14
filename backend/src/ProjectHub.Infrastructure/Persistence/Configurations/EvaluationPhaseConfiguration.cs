using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectHub.Domain.Entities;

namespace ProjectHub.Infrastructure.Persistence.Configurations;

public class TrackEvaluationPhaseConfiguration : IEntityTypeConfiguration<TrackEvaluationPhase>
{
    public void Configure(EntityTypeBuilder<TrackEvaluationPhase> builder)
    {
        builder.HasIndex(e => new { e.CollegeId, e.AcademicTrackId, e.OrderIndex });
        builder.Property(e => e.Name).HasMaxLength(150).IsRequired();
        builder.Property(e => e.DeliverableLabel).HasMaxLength(150);
        builder.Property(e => e.AllowedFileTypes).HasMaxLength(100);

        builder.HasOne(e => e.AcademicTrack)
            .WithMany()
            .HasForeignKey(e => e.AcademicTrackId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class TrackEvaluationCriterionConfiguration : IEntityTypeConfiguration<TrackEvaluationCriterion>
{
    public void Configure(EntityTypeBuilder<TrackEvaluationCriterion> builder)
    {
        builder.HasIndex(e => new { e.CollegeId, e.PhaseId, e.OrderIndex });
        builder.Property(e => e.Title).HasMaxLength(150).IsRequired();
        builder.Property(e => e.MaxMarks).HasPrecision(6, 2);

        builder.HasOne(e => e.Phase)
            .WithMany(p => p.Criteria)
            .HasForeignKey(e => e.PhaseId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public class TeamPhaseSubmissionConfiguration : IEntityTypeConfiguration<TeamPhaseSubmission>
{
    public void Configure(EntityTypeBuilder<TeamPhaseSubmission> builder)
    {
        builder.HasIndex(e => new { e.CollegeId, e.ProjectTeamId, e.PhaseId }).IsUnique();
        builder.Property(e => e.StorageKey).HasMaxLength(500).IsRequired();
        builder.Property(e => e.FileName).HasMaxLength(255).IsRequired();
        builder.Property(e => e.ContentType).HasMaxLength(150).IsRequired();
        builder.Property(e => e.ReviewerRemarks).HasMaxLength(1000);

        builder.HasOne(e => e.ProjectTeam)
            .WithMany()
            .HasForeignKey(e => e.ProjectTeamId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(e => e.Phase)
            .WithMany()
            .HasForeignKey(e => e.PhaseId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(e => e.SubmittedByUser)
            .WithMany()
            .HasForeignKey(e => e.SubmittedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(e => e.ReviewedByUser)
            .WithMany()
            .HasForeignKey(e => e.ReviewedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class TeamPhaseScoreConfiguration : IEntityTypeConfiguration<TeamPhaseScore>
{
    public void Configure(EntityTypeBuilder<TeamPhaseScore> builder)
    {
        builder.HasIndex(e => new { e.CollegeId, e.ProjectTeamId, e.PhaseId, e.CriterionId, e.StudentUserId });
        builder.Property(e => e.Score).HasPrecision(6, 2);
        builder.Property(e => e.Remarks).HasMaxLength(1000);

        builder.HasOne(e => e.ProjectTeam)
            .WithMany()
            .HasForeignKey(e => e.ProjectTeamId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(e => e.Phase)
            .WithMany()
            .HasForeignKey(e => e.PhaseId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(e => e.Criterion)
            .WithMany()
            .HasForeignKey(e => e.CriterionId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(e => e.StudentUser)
            .WithMany()
            .HasForeignKey(e => e.StudentUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(e => e.EvaluatorUser)
            .WithMany()
            .HasForeignKey(e => e.EvaluatorUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
