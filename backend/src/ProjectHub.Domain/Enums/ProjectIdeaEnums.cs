using System.Text.Json.Serialization;

namespace ProjectHub.Domain.Enums;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ProjectIdeaSource
{
    Existing = 1,
    StudentSubmitted = 2
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ProjectIdeaStatus
{
    PendingApproval = 1,
    Approved = 2,
    RevisionRequested = 3,
    Rejected = 4
}
