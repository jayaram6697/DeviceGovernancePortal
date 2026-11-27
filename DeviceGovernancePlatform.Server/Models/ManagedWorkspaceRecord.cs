namespace DeviceGovernancePlatform.Server.Models;

public sealed class ManagedWorkspaceRecord
{
    public required Guid Id { get; set; }
    public required Guid TenantId { get; set; }
    public required string Name { get; set; }
    public required string Description { get; set; }
    public bool IsEnabled { get; set; } = true;
    public required DateTimeOffset CreatedAt { get; set; }
    public required DateTimeOffset UpdatedAt { get; set; }
}
