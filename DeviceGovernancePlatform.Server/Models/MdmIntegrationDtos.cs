using System.ComponentModel.DataAnnotations;

namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Provider connection, schedule, health, and permission information.</summary>
public sealed record MdmIntegrationsResponse(
    IReadOnlyList<MdmProviderResponse> Providers,
    bool CanManage,
    int StaleDeviceCount,
    int IntegrationErrorCount,
    int QueueBacklog,
    DateTimeOffset? LastSuccessfulSyncAt,
    bool DeviceDataIsFresh);

/// <summary>One mobile device management provider and its current status.</summary>
public sealed record MdmProviderResponse(
    string ProviderId,
    string Name,
    string Status,
    DateTimeOffset? LastSyncAt,
    DateTimeOffset? NextSyncAt,
    int DevicesSynced,
    IReadOnlyList<string> Capabilities,
    int ScheduleMinutes,
    bool UsesSimulator,
    string TenantIdentifier,
    string ClientId,
    bool ConsentGranted);

/// <summary>A completed or failed provider sync shown in the history list.</summary>
public sealed record MdmSyncHistoryResponse(
    Guid Id,
    string ProviderId,
    string ProviderName,
    Guid CorrelationId,
    DateTimeOffset OccurredAt,
    string ActorDisplayName,
    string Outcome,
    int DevicesUpdated,
    string ErrorMessage);

/// <summary>Provider tenant and application consent settings.</summary>
public sealed record MdmConnectRequest
{
    [Required, StringLength(200)]
    public required string TenantIdentifier { get; init; }

    [Required, StringLength(200)]
    public required string ClientId { get; init; }

    public bool ConsentGranted { get; init; }

    [StringLength(4000)]
    public string ClientSecret { get; init; } = "";
}

/// <summary>A permitted sync schedule interval in minutes.</summary>
public sealed record MdmScheduleRequest
{
    [Range(15, 1440)]
    public int ScheduleMinutes { get; init; }
}

/// <summary>Options for running a provider sync with the development adapter.</summary>
public sealed record MdmSyncRequest
{
    public bool SimulateFailure { get; init; }
}
