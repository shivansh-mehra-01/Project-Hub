using ProjectHub.Domain.Common;
using ProjectHub.Domain.Enums;

namespace ProjectHub.Domain.Entities;

/// <summary>
/// Represents a project idea within an AcademicTrack/Project Window.
/// Can be a pre-approved Existing idea (added by HOD/Coordinator) or a StudentSubmitted idea requiring approval.
/// Once Approved, it becomes eligible for team formation.
/// </summary>
public class ProjectIdea : BaseEntity, ITenantEntity
{
    public Guid CollegeId { get; set; }
    public Guid DepartmentId { get; set; }
    public Guid AcademicTrackId { get; set; }

    public string Title { get; set; } = string.Empty;
    public string ProblemStatement { get; set; } = string.Empty;
    public string ProposedSolution { get; set; } = string.Empty;
    public string Abstract { get; set; } = string.Empty;
    public string DomainTag { get; set; } = string.Empty;
    public string SdgCode { get; set; } = string.Empty;
    public string? SecondarySdgCodesCsv { get; set; }

    public ProjectIdeaSource Source { get; set; } = ProjectIdeaSource.StudentSubmitted;
    public ProjectIdeaStatus Status { get; set; } = ProjectIdeaStatus.PendingApproval;

    public Guid SubmittedByUserId { get; set; }
    public Guid? ReviewedByUserId { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
    public string? ReviewRemarks { get; set; }

    /// <summary>
    /// Set when a ProjectTeam is created from this idea so it cannot be double-claimed.
    /// </summary>
    public Guid? ClaimedByTeamId { get; set; }

    // Navigations
    public CollegeTenant? College { get; set; }
    public Department? Department { get; set; }
    public AcademicTrack? AcademicTrack { get; set; }
    public UserAccount? SubmittedByUser { get; set; }
    public UserAccount? ReviewedByUser { get; set; }
    public ProjectTeam? ClaimedByTeam { get; set; }
}
