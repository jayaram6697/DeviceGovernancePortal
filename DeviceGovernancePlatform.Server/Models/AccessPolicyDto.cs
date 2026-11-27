namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Read-only access rules and blocked-reason messages for the portal.</summary>
public sealed record AccessPolicyResponse(
    int FreshnessWindowMinutes,
    int SessionLengthHours,
    bool CanEdit,
    IReadOnlyList<AccessBlockedReasonResponse> BlockedReasons);

/// <summary>A plain-language message for an access-check reason code.</summary>
public sealed record AccessBlockedReasonResponse(string Code, string Message);
