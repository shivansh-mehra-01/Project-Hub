using ProjectHub.Domain.Common;

namespace ProjectHub.Domain.Entities;

/// <summary>
/// Private chat message within a specific ProjectTeam, strictly accessible only to
/// the team's active members and its assigned Faculty Guide.
/// </summary>
public class TeamMessage : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid ProjectTeamId { get; set; }
    public Guid SenderUserId { get; set; }
    public Guid? RecipientUserId { get; set; }
    public string SenderRoleLabel { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public DateTime SentAtUtc { get; set; } = DateTime.UtcNow;

    public bool IsPinned { get; set; }
    public DateTime? PinnedAtUtc { get; set; }
    public string? AttachmentStorageKey { get; set; }
    public string? AttachmentFileName { get; set; }
    public string? AttachmentContentType { get; set; }
    public long? AttachmentSizeBytes { get; set; }

    public ProjectTeam? ProjectTeam { get; set; }
    public UserAccount? SenderUser { get; set; }
    public UserAccount? RecipientUser { get; set; }
}
