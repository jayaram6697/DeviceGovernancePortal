namespace DeviceGovernancePlatform.Server.Models;

public sealed record WorkApplicationRecord
{
    public required Guid Id { get; init; }
    public required Guid TenantId { get; init; }
    public required string Name { get; init; }
    public required string WebAddress { get; init; }
    public required string AppId { get; init; }
    public required string AllowedWorkspaceIds { get; init; }
    public required string ApiScopes { get; init; }
    public required bool IsEnabled { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateTimeOffset UpdatedAt { get; init; }
}
