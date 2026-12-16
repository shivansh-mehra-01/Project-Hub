using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectHub.Domain.Entities;

namespace ProjectHub.Infrastructure.Persistence.Configurations;

public class TeamMessageConfiguration : IEntityTypeConfiguration<TeamMessage>
{
    public void Configure(EntityTypeBuilder<TeamMessage> builder)
    {
        builder.ToTable("TeamMessages");

        builder.HasKey(m => m.Id);

        builder.Property(m => m.SenderRoleLabel)
            .IsRequired()
            .HasMaxLength(60);

        builder.Property(m => m.Message)
            .IsRequired()
            .HasMaxLength(2000);

        builder.Property(m => m.AttachmentStorageKey)
            .HasMaxLength(500);

        builder.Property(m => m.AttachmentFileName)
            .HasMaxLength(255);

        builder.Property(m => m.AttachmentContentType)
            .HasMaxLength(120);

        builder.HasIndex(m => new { m.CollegeId, m.ProjectTeamId, m.SentAtUtc });

        builder.HasOne(m => m.ProjectTeam)
            .WithMany()
            .HasForeignKey(m => m.ProjectTeamId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(m => m.SenderUser)
            .WithMany()
            .HasForeignKey(m => m.SenderUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
