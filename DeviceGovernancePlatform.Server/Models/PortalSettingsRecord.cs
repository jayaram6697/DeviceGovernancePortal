namespace DeviceGovernancePlatform.Server.Models;

public sealed class PortalSettingsRecord
{
    public required Guid Id { get; set; }
    public required Guid TenantId { get; set; }
    public required Guid WorkspaceId { get; set; }
    public required string TimeZoneId { get; set; }
    public bool RequireSecondApprovalForWipe { get; set; }
    public int FreshnessWindowMinutes { get; set; }
    public int SessionLengthHours { get; set; }
    public required string BlockedReasonsJson { get; set; }
    public required DateTimeOffset UpdatedAt { get; set; }
}
