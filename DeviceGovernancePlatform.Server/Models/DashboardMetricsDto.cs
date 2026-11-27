namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Workspace-scoped device, activity, and provider health totals for the dashboard.</summary>
public sealed record DashboardMetricsDto(
    int TotalEnrolled,
    int PendingApproval,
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
    DateTimeOffset? LastSuccessfulSyncAt,
    int StaleProviderData,
    int IntegrationErrors,
    int QueueBacklog);
