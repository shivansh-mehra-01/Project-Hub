using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectHub.Domain.Entities;

namespace ProjectHub.Infrastructure.Persistence.Configurations;

public class ProjectIdeaConfiguration : IEntityTypeConfiguration<ProjectIdea>
{
    public void Configure(EntityTypeBuilder<ProjectIdea> builder)
    {
        builder.ToTable("ProjectIdeas");

        builder.HasKey(i => i.Id);

        builder.Property(i => i.Title)
            .IsRequired()
            .HasMaxLength(300);

        builder.Property(i => i.ProblemStatement)
            .HasMaxLength(1500);

        builder.Property(i => i.ProposedSolution)
            .HasMaxLength(1500);

        builder.Property(i => i.Abstract)
            .IsRequired()
            .HasMaxLength(3500);

        builder.Property(i => i.DomainTag)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(i => i.SdgCode)
            .IsRequired()
            .HasMaxLength(20);

        builder.Property(i => i.SecondarySdgCodesCsv)
            .HasMaxLength(50);

        builder.Property(i => i.Source)
            .HasConversion<string>()
            .HasMaxLength(50);

        builder.Property(i => i.Status)
            .HasConversion<string>()
            .HasMaxLength(50);

        builder.Property(i => i.ReviewRemarks)
            .HasMaxLength(1000);

        builder.HasIndex(i => new { i.CollegeId, i.DepartmentId, i.AcademicTrackId, i.Status });
        builder.HasIndex(i => new { i.CollegeId, i.SubmittedByUserId });

        builder.HasOne(i => i.College)
            .WithMany()
            .HasForeignKey(i => i.CollegeId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.Department)
            .WithMany()
            .HasForeignKey(i => i.DepartmentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.AcademicTrack)
            .WithMany()
            .HasForeignKey(i => i.AcademicTrackId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.SubmittedByUser)
            .WithMany()
            .HasForeignKey(i => i.SubmittedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.ReviewedByUser)
            .WithMany()
            .HasForeignKey(i => i.ReviewedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(i => i.ClaimedByTeam)
            .WithOne(t => t.ProjectIdea)
            .HasForeignKey<ProjectTeam>(t => t.ProjectIdeaId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
