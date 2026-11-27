namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Saved settings for the selected tenant and workspace.</summary>
public sealed record PortalSettingsResponse(
    string TimeZoneId,
    bool RequireSecondApprovalForWipe,
    int FreshnessWindowMinutes,
    int SessionLengthHours,
    bool CanEdit,
    IReadOnlyList<AccessBlockedReasonResponse> BlockedReasons,
    DateTimeOffset UpdatedAt);

/// <summary>Settings changes for the selected tenant and workspace.</summary>
public sealed record UpdatePortalSettingsRequest(
    string TimeZoneId,
    bool RequireSecondApprovalForWipe,
    int FreshnessWindowMinutes,
    int SessionLengthHours,
    IReadOnlyList<AccessBlockedReasonResponse> BlockedReasons);

/// <summary>Changes to access timing rules and blocked-reason messages.</summary>
public sealed record UpdateAccessPolicyRequest(
    int FreshnessWindowMinutes,
    int SessionLengthHours,
    IReadOnlyList<AccessBlockedReasonResponse> BlockedReasons);
