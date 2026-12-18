using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectHub.Domain.Entities;

namespace ProjectHub.Infrastructure.Persistence.Configurations;

public class EvaluationPlanConfiguration : IEntityTypeConfiguration<EvaluationPlan>
{
    public void Configure(EntityTypeBuilder<EvaluationPlan> builder)
    {
        builder.HasIndex(e => new { e.CollegeId, e.AcademicTrackId }).IsUnique().HasFilter("\"IsDeleted\" = false");
        builder.HasIndex(e => new { e.CollegeId, e.DepartmentId });
        builder.Property(e => e.DeclaredMaxMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.Department).WithMany().HasForeignKey(e => e.DepartmentId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.AcademicTrack).WithMany().HasForeignKey(e => e.AcademicTrackId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class EvaluationPlanVersionConfiguration : IEntityTypeConfiguration<EvaluationPlanVersion>
{
    public void Configure(EntityTypeBuilder<EvaluationPlanVersion> builder)
    {
        builder.HasIndex(e => new { e.EvaluationPlanId, e.VersionNumber }).IsUnique().HasFilter("\"IsDeleted\" = false");
        builder.HasOne(e => e.EvaluationPlan).WithMany(p => p.Versions).HasForeignKey(e => e.EvaluationPlanId).OnDelete(DeleteBehavior.Cascade);
    }
}

public class EvaluationStageConfigConfiguration : IEntityTypeConfiguration<EvaluationStageConfig>
{
    public void Configure(EntityTypeBuilder<EvaluationStageConfig> builder)
    {
        builder.HasIndex(e => new { e.EvaluationPlanVersionId, e.OrderIndex });
        builder.Property(e => e.MaxMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.PlanVersion).WithMany(v => v.Stages).HasForeignKey(e => e.EvaluationPlanVersionId).OnDelete(DeleteBehavior.Cascade);
    }
}

public class StageDependencyConfiguration : IEntityTypeConfiguration<StageDependency>
{
    public void Configure(EntityTypeBuilder<StageDependency> builder)
    {
        builder.HasIndex(e => new { e.EvaluationPlanVersionId, e.StageConfigId });
        builder.Property(e => e.MinimumMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.PlanVersion).WithMany(v => v.Dependencies).HasForeignKey(e => e.EvaluationPlanVersionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StageConfig).WithMany().HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Cascade);
    }
}

public class FlexibleRequirementGroupConfiguration : IEntityTypeConfiguration<FlexibleRequirementGroup>
{
    public void Configure(EntityTypeBuilder<FlexibleRequirementGroup> builder)
    {
        builder.Property(e => e.MaxMarks).HasPrecision(7, 2);
        builder.Property(e => e.MarksPerArtifact).HasPrecision(7, 2);
        builder.HasOne(e => e.StageConfig).WithMany(s => s.FlexibleGroups).HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Cascade);
    }
}

public class EvaluationRequirementConfiguration : IEntityTypeConfiguration<EvaluationRequirement>
{
    public void Configure(EntityTypeBuilder<EvaluationRequirement> builder)
    {
        builder.HasIndex(e => new { e.StageConfigId, e.OrderIndex });
        builder.Property(e => e.MaxMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.StageConfig).WithMany(s => s.Requirements).HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.FlexibleGroup).WithMany().HasForeignKey(e => e.FlexibleGroupId).OnDelete(DeleteBehavior.SetNull);
    }
}

public class EvaluationStageRubricCriterionConfiguration : IEntityTypeConfiguration<EvaluationStageRubricCriterion>
{
    public void Configure(EntityTypeBuilder<EvaluationStageRubricCriterion> builder)
    {
        builder.HasIndex(e => new { e.StageConfigId, e.OrderIndex });
        builder.Property(e => e.MaxMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.StageConfig).WithMany(s => s.RubricCriteria).HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Cascade);
    }
}

public class TeamStageProgressConfiguration : IEntityTypeConfiguration<TeamStageProgress>
{
    public void Configure(EntityTypeBuilder<TeamStageProgress> builder)
    {
        builder.HasIndex(e => new { e.ProjectTeamId, e.StageConfigId }).IsUnique().HasFilter("\"IsDeleted\" = false");
        builder.Property(e => e.OriginalMaxMarks).HasPrecision(7, 2);
        builder.Property(e => e.ApplicableMaxMarks).HasPrecision(7, 2);
        builder.Property(e => e.EarnedMarks).HasPrecision(7, 2);
        builder.Property(e => e.NormalizedMarks).HasPrecision(7, 2);
        builder.Property(e => e.FinalMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.ProjectTeam).WithMany().HasForeignKey(e => e.ProjectTeamId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StageConfig).WithMany().HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class TeamArtifactSelectionConfiguration : IEntityTypeConfiguration<TeamArtifactSelection>
{
    public void Configure(EntityTypeBuilder<TeamArtifactSelection> builder)
    {
        builder.HasIndex(e => new { e.ProjectTeamId, e.FlexibleGroupId, e.ArtifactKey }).IsUnique().HasFilter("\"IsDeleted\" = false");
        builder.HasOne(e => e.ProjectTeam).WithMany().HasForeignKey(e => e.ProjectTeamId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.FlexibleGroup).WithMany().HasForeignKey(e => e.FlexibleGroupId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class RequirementSubmissionConfiguration : IEntityTypeConfiguration<RequirementSubmission>
{
    public void Configure(EntityTypeBuilder<RequirementSubmission> builder)
    {
        builder.HasIndex(e => new { e.ProjectTeamId, e.RequirementId, e.ArtifactSelectionId });
        builder.Property(e => e.AwardedMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.ProjectTeam).WithMany().HasForeignKey(e => e.ProjectTeamId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StageConfig).WithMany().HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.Requirement).WithMany().HasForeignKey(e => e.RequirementId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.SubmittedByUser).WithMany().HasForeignKey(e => e.SubmittedByUserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.ReviewedByUser).WithMany().HasForeignKey(e => e.ReviewedByUserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class RequirementSubmissionVersionConfiguration : IEntityTypeConfiguration<RequirementSubmissionVersion>
{
    public void Configure(EntityTypeBuilder<RequirementSubmissionVersion> builder)
    {
        builder.HasIndex(e => new { e.RequirementSubmissionId, e.VersionNumber }).IsUnique().HasFilter("\"IsDeleted\" = false");
        builder.HasOne(e => e.RequirementSubmission).WithMany(s => s.Versions).HasForeignKey(e => e.RequirementSubmissionId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.SubmittedByUser).WithMany().HasForeignKey(e => e.SubmittedByUserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class EvaluationAdjustmentRequestConfiguration : IEntityTypeConfiguration<EvaluationAdjustmentRequest>
{
    public void Configure(EntityTypeBuilder<EvaluationAdjustmentRequest> builder)
    {
        builder.HasIndex(e => new { e.ProjectTeamId, e.RequirementId, e.Status });
        builder.HasOne(e => e.ProjectTeam).WithMany().HasForeignKey(e => e.ProjectTeamId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StageConfig).WithMany().HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.Requirement).WithMany().HasForeignKey(e => e.RequirementId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.RequestedByUser).WithMany().HasForeignKey(e => e.RequestedByUserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class TeamStageEvaluationRecordConfiguration : IEntityTypeConfiguration<TeamStageEvaluationRecord>
{
    public void Configure(EntityTypeBuilder<TeamStageEvaluationRecord> builder)
    {
        builder.HasIndex(e => new { e.ProjectTeamId, e.StageConfigId, e.RubricCriterionId, e.StudentUserId, e.EvaluatorUserId });
        builder.Property(e => e.Score).HasPrecision(7, 2);
        builder.Property(e => e.MaxMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.ProjectTeam).WithMany().HasForeignKey(e => e.ProjectTeamId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StageConfig).WithMany().HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.RubricCriterion).WithMany().HasForeignKey(e => e.RubricCriterionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StudentUser).WithMany().HasForeignKey(e => e.StudentUserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.EvaluatorUser).WithMany().HasForeignKey(e => e.EvaluatorUserId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class EvaluationScheduleEntryConfiguration : IEntityTypeConfiguration<EvaluationScheduleEntry>
{
    public void Configure(EntityTypeBuilder<EvaluationScheduleEntry> builder)
    {
        builder.HasIndex(e => new { e.CollegeId, e.AcademicTrackId, e.StageConfigId });
        builder.HasOne(e => e.AcademicTrack).WithMany().HasForeignKey(e => e.AcademicTrackId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StageConfig).WithMany().HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.ProjectTeam).WithMany().HasForeignKey(e => e.ProjectTeamId).OnDelete(DeleteBehavior.Restrict);
    }
}

public class EvaluationAuditLogConfiguration : IEntityTypeConfiguration<EvaluationAuditLog>
{
    public void Configure(EntityTypeBuilder<EvaluationAuditLog> builder)
    {
        builder.HasIndex(e => new { e.CollegeId, e.AcademicTrackId, e.TimestampUtc });
        builder.HasIndex(e => new { e.CollegeId, e.ProjectTeamId, e.TimestampUtc });
    }
}

public class TeamRequirementOverrideConfiguration : IEntityTypeConfiguration<TeamRequirementOverride>
{
    public void Configure(EntityTypeBuilder<TeamRequirementOverride> builder)
    {
        builder.HasIndex(e => new { e.ProjectTeamId, e.RequirementId }).IsUnique().HasFilter("\"IsDeleted\" = false");
        builder.Property(e => e.CustomMaxMarks).HasPrecision(7, 2);
        builder.HasOne(e => e.ProjectTeam).WithMany().HasForeignKey(e => e.ProjectTeamId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.StageConfig).WithMany().HasForeignKey(e => e.StageConfigId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(e => e.Requirement).WithMany().HasForeignKey(e => e.RequirementId).OnDelete(DeleteBehavior.Restrict);
    }
}
