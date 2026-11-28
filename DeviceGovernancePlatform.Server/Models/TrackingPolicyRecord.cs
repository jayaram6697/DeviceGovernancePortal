namespace DeviceGovernancePlatform.Server.Models;

public sealed class TrackingPolicyRecord
{
    public required Guid Id { get; set; }
    public required Guid TenantId { get; set; }
    public required Guid WorkspaceId { get; set; }
    public int ActiveWithinHours { get; set; } = 24;
    public int InactiveAfterDays { get; set; } = 7;
    public int DormantAfterDays { get; set; } = 30;
    public int RetentionDays { get; set; } = 365;
    public required DateTimeOffset UpdatedAt { get; set; }
}
