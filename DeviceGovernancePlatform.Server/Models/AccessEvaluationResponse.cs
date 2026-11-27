namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Server-evaluated work-app access decision and its policy checks.</summary>
public sealed record AccessEvaluationResponse
{
    public required string Decision { get; init; }
    public required string ReasonCode { get; init; }
    public required string ReasonMessage { get; init; }
    public required Guid CorrelationId { get; init; }
    public required DateTimeOffset EvaluatedAt { get; init; }
    public required IReadOnlyList<AccessEvaluationCheckResponse> Checks { get; init; }
}

/// <summary>Result of one server-side access requirement.</summary>
public sealed record AccessEvaluationCheckResponse(string Code, bool Passed, string? ReasonCode);
