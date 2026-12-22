using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectHub.Domain.Entities;

namespace ProjectHub.Infrastructure.Persistence.Configurations;

public class DeviceTokenConfiguration : IEntityTypeConfiguration<DeviceToken>
{
    public void Configure(EntityTypeBuilder<DeviceToken> builder)
    {
        builder.ToTable("DeviceTokens");
        builder.HasKey(d => d.Id);

        builder.Property(d => d.Token).HasMaxLength(512).IsRequired();
        builder.Property(d => d.Platform).HasMaxLength(32).IsRequired();
        builder.Property(d => d.DeviceId).HasMaxLength(128);
        builder.Property(d => d.AppVersion).HasMaxLength(32);

        builder.HasIndex(d => new { d.UserId, d.Token }).IsUnique();
        builder.HasIndex(d => new { d.CollegeId, d.UserId, d.IsActive });
    }
}
