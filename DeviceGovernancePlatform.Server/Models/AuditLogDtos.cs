namespace DeviceGovernancePlatform.Server.Models;

/// <summary>A page of audit events for one tenant workspace.</summary>
public sealed record AuditLogPageResponse(
    IReadOnlyList<AuditLogEntryResponse> Items,
    int Page,
    int PageSize,
    int TotalCount);

/// <summary>One audit event and its integrity-chain references.</summary>
public sealed record AuditLogEntryResponse(
    Guid Id,
    Guid CorrelationId,
    DateTimeOffset OccurredAt,
    string ActorDisplayName,
    string ActorRole,
    string Action,
    string TargetType,
    Guid TargetId,
    string TargetDisplayName,
    string Outcome,
    string Reason,
    string PreviousHash,
    string EntryHash);

/// <summary>Result of verifying the workspace audit hash chain.</summary>
public sealed record AuditIntegrityResponse(
    bool IsValid,
    int VerifiedEntries,
    string? FirstInvalidEntryId,
    string LatestHash);
