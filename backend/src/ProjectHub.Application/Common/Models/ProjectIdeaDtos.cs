using ProjectHub.Domain.Enums;

namespace ProjectHub.Application.Common.Models;

public record ProjectIdeaItemDto
{
    public Guid Id { get; init; }
    public Guid AcademicTrackId { get; init; }
    public string TrackName { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public string ProblemStatement { get; init; } = string.Empty;
    public string ProposedSolution { get; init; } = string.Empty;
    public string Abstract { get; init; } = string.Empty;
    public string DomainTag { get; init; } = string.Empty;
    public string SdgCode { get; init; } = string.Empty;
    public List<string> SecondarySdgCodes { get; init; } = new();
    public ProjectIdeaSource Source { get; init; }
    public ProjectIdeaStatus Status { get; init; }
    public Guid SubmittedByUserId { get; init; }
    public string SubmittedByName { get; init; } = string.Empty;
    public string? ReviewedByName { get; init; }
    public DateTime? ReviewedAtUtc { get; init; }
    public string? ReviewRemarks { get; init; }
    public Guid? ClaimedByTeamId { get; init; }
    public DateTime CreatedAtUtc { get; init; }
}

public record StudentProjectIdeasResponse
{
    public List<ProjectIdeaItemDto> ExistingIdeas { get; init; } = new();
    public List<ProjectIdeaItemDto> MyIdeas { get; init; } = new();
}

public record SubmitProjectIdeaRequest
{
    public Guid? AcademicTrackId { get; init; }
    public string Title { get; init; } = string.Empty;
    public string? ProblemStatement { get; init; }
    public string? ProposedSolution { get; init; }
    public string Abstract { get; init; } = string.Empty;
    public string? DomainTag { get; init; }
    public string? SdgCode { get; init; }
    public List<string>? SecondarySdgCodes { get; init; }
}

public record BulkIdeaPreviewRowDto
{
    public int RowNumber { get; init; }
    public string Title { get; init; } = string.Empty;
    public string ProblemStatement { get; init; } = string.Empty;
    public string ProposedSolution { get; init; } = string.Empty;
    public string DomainTag { get; init; } = string.Empty;
    public string SdgCode { get; init; } = string.Empty;
    public List<string> SecondarySdgCodes { get; init; } = new();
    public bool IsValid { get; init; }
    public List<string> Errors { get; init; } = new();
}

public record BulkIdeaPreviewResponse
{
    public int TotalRows { get; init; }
    public int ValidRows { get; init; }
    public int InvalidRows { get; init; }
    public List<BulkIdeaPreviewRowDto> Rows { get; init; } = new();
}

public record BulkImportProjectIdeasRequest
{
    public Guid? AcademicTrackId { get; init; }
    public List<SubmitProjectIdeaRequest> Ideas { get; init; } = new();
}

public record ReviewProjectIdeaRequest
{
    public bool IsApproved { get; init; }
    public string? Remarks { get; init; }
}

public record SubmitTeamForApprovalRequest
{
    public Guid? PreferredGuideUserId { get; init; }
    public string? Remarks { get; init; }
}
