using System.Text.Json.Serialization;

namespace ProjectHub.Domain.Enums;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum EvalPlanStatus
{
    Draft = 0,
    Published = 1
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum EvalScope
{
    Team = 1,
    Individual = 2
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum EvalMarkedBy
{
    Guide = 1,
    HodOrCoordinator = 2,
    Any = 3
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum EvalSubmissionType
{
    File = 1,
    Url = 2
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum EvalSubmissionStatus
{
    Pending = 0,
    Approved = 1,
    RevisionRequested = 2
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum EvalScoreStatus
{
    Draft = 0,
    Submitted = 1,
    Locked = 2
}
