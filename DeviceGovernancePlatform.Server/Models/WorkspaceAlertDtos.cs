namespace DeviceGovernancePlatform.Server.Models;

/// <summary>One persistent workspace alert and its acknowledgement state.</summary>
public sealed record WorkspaceAlertResponse(
    Guid Id,
    string AlertType,
    string Title,
    string Description,
    DateTimeOffset OccurredAt,
    Guid? TargetId,
    string TargetDisplayName,
    string Status,
    Guid CorrelationId);

/// <summary>Alerts and the unread count for a tenant workspace.</summary>
public sealed record WorkspaceAlertListResponse(
    IReadOnlyList<WorkspaceAlertResponse> Items,
    int TotalCount,
    int UnreadCount);

