namespace DeviceGovernancePlatform.Server.Models;

public sealed record MdmIntegrationSettings
{
    public required Guid Id { get; init; }
    public required Guid TenantId { get; init; }
    public required Guid WorkspaceId { get; init; }
    public required string ProviderId { get; init; }
    public required bool IsConnected { get; init; }
    public required bool ConsentGranted { get; init; }
    public required string TenantIdentifier { get; init; }
    public required string ClientId { get; init; }
    public required string EncryptedClientSecret { get; init; }
    public required int ScheduleMinutes { get; init; }
    public DateTimeOffset? LastSyncAt { get; init; }
    public required string LastSyncResult { get; init; }
    public required int LastDevicesSynced { get; init; }
    public required string LastSyncError { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateTimeOffset UpdatedAt { get; init; }
}

public sealed record MdmSyncHistoryRecord
{
    public required Guid Id { get; init; }
    public required Guid TenantId { get; init; }
    public required Guid WorkspaceId { get; init; }
    public required string ProviderId { get; init; }
    public required Guid CorrelationId { get; init; }
    public required DateTimeOffset OccurredAt { get; init; }
    public required Guid ActorUserId { get; init; }
    public required string ActorDisplayName { get; init; }
    public required string Outcome { get; init; }
    public required int DevicesUpdated { get; init; }
    public required string ErrorMessage { get; init; }
}
