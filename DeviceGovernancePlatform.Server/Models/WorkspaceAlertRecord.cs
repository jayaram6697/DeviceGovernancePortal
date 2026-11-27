namespace DeviceGovernancePlatform.Server.Models;

public sealed record WorkspaceAlertRecord
{
    public required Guid Id { get; init; }
    public required Guid TenantId { get; init; }
    public required Guid WorkspaceId { get; init; }
    public required string Fingerprint { get; init; }
    public required string AlertType { get; init; }
    public required string Title { get; init; }
    public required string Description { get; init; }
    public Guid? TargetId { get; init; }
    public required string TargetDisplayName { get; init; }
    public required string Status { get; init; }
    public required DateTimeOffset OccurredAt { get; init; }
    public DateTimeOffset? AcknowledgedAt { get; init; }
    public required Guid CorrelationId { get; init; }
    public required DateTimeOffset UpdatedAt { get; init; }
}
