using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace DeviceGovernancePlatform.Server.Models;

/// <summary>One timestamped signal in a device's activity history.</summary>
public sealed record DeviceSignalResponse(
    string Name,
    DateTimeOffset? OccurredAt,
    string Source,
    string Freshness,
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId);

/// <summary>Masked hardware identifiers stored for a device.</summary>
public sealed record DeviceIdentifiersResponse(
    Guid DeviceId,
    string DisplayId,
    string MaskedSerialNumber,
    string? MaskedImei,
    string? MaskedMacAddress,
    string Source,
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId);

/// <summary>A masked network observation associated with a device.</summary>
public sealed record DeviceNetworkObservationResponse(
    DateTimeOffset? ObservedAt,
    string? MaskedIpAddress,
    string Source,
    string Freshness,
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId);

/// <summary>A device session signal with its source and observed time.</summary>
public sealed record DeviceSessionResponse(
    string Event,
    DateTimeOffset? OccurredAt,
    string Source,
    string Freshness,
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId);

/// <summary>Summarized work-app usage activity for a device.</summary>
public sealed record DeviceUsageResponse(
    string Signal,
    DateTimeOffset? OccurredAt,
    string Source,
    string Freshness,
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId);

/// <summary>An administrative audit event for a device.</summary>
public sealed record DeviceAuditResponse(
    Guid Id,
    Guid CorrelationId,
    DateTimeOffset OccurredAt,
    string ActorDisplayName,
    string ActorRole,
    string Action,
    string Outcome,
    string Reason,
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId);

/// <summary>A tracking policy for a tenant workspace.</summary>
public sealed record TrackingPolicyResponse(
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId,
    int ActiveWithinHours,
    int InactiveAfterDays,
    int DormantAfterDays,
    int RetentionDays,
    DateTimeOffset UpdatedAt);

/// <summary>Validated tracking policy values and the reason for the change.</summary>
public sealed record UpdateTrackingPolicyRequest
{
    [Range(1, 24)]
    public int ActiveWithinHours { get; init; } = 24;

    [Range(2, 90)]
    public int InactiveAfterDays { get; init; } = 7;

    [Range(3, 365)]
    public int DormantAfterDays { get; init; } = 30;

    [Range(30, 3650)]
    public int RetentionDays { get; init; } = 365;

    [Required, StringLength(500, MinimumLength = 12)]
    public required string Reason { get; init; }
}

/// <summary>Reason required for a device lifecycle action.</summary>
public sealed record DeviceActionReasonRequest
{
    [Required, StringLength(500, MinimumLength = 12)]
    public required string Reason { get; init; }
}

/// <summary>Dashboard counts for device lifecycle and usage in one workspace.</summary>
public sealed record TrackingDashboardResponse(
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId,
    int Enrolled,
    int Pending,
    int Approved,
    int NonCompliant,
    int Suspended,
    int Revoked,
    int Retired,
    int ActiveToday,
    int RecentlyActive,
    int Inactive,
    int Dormant,
    int NeverUsed,
    int Unknown,
    DateTimeOffset GeneratedAt);

/// <summary>A device classified as inactive under the selected tracking policy.</summary>
public sealed record InactiveDeviceResponse(
    Guid DeviceId,
    string DisplayId,
    string DeviceName,
    string OwnerDisplayName,
    string ApprovalState,
    string ComplianceState,
    DateTimeOffset? LastActivityAt,
    string ActivityClassification,
    [property: JsonPropertyName("tenant_id")] Guid TenantId,
    [property: JsonPropertyName("workspace_id")] Guid WorkspaceId);
