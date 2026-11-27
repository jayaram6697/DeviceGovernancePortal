namespace DeviceGovernancePlatform.Server.Models;

public sealed record RemoteCommandRecord
{
    public required Guid Id { get; init; }
    public required Guid TenantId { get; init; }
    public required Guid WorkspaceId { get; init; }
    public required Guid DeviceId { get; init; }
    public required string ProviderId { get; init; }
    public required string Command { get; init; }
    public required string Reason { get; init; }
    public required string Status { get; init; }
    public required string ProviderOperationId { get; init; }
    public required string FailureReason { get; init; }
    public required Guid CorrelationId { get; init; }
    public required Guid RequestedByUserId { get; init; }
    public required string RequestedBy { get; init; }
    public required DateTimeOffset RequestedAt { get; init; }
    public required DateTimeOffset UpdatedAt { get; init; }
    public required bool RequiresSecondApproval { get; init; }
    public required string SecondApprovalStatus { get; init; }
    public required Guid SecondApprovedByUserId { get; init; }
    public required string SecondApprovedBy { get; init; }
}
