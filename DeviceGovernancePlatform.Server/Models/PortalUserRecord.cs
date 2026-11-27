namespace DeviceGovernancePlatform.Server.Models;

public sealed class PortalUserRecord
{
    public required Guid Id { get; set; }
    public required Guid TenantId { get; set; }
    public required string DisplayName { get; set; }
    public required string Email { get; set; }
    public required string PasswordHash { get; set; }
    public required string Role { get; set; }
    public required string WorkspaceIdsJson { get; set; }
    public bool IsEnabled { get; set; } = true;
    public required DateTimeOffset CreatedAt { get; set; }
    public required DateTimeOffset UpdatedAt { get; set; }
}
