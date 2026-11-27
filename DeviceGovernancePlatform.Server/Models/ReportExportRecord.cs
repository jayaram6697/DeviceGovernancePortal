namespace DeviceGovernancePlatform.Server.Models;

public sealed record ReportExportRecord
{
    public required Guid Id { get; init; }
    public required Guid TenantId { get; init; }
    public required Guid WorkspaceId { get; init; }
    public required string ReportType { get; init; }
    public required string Format { get; init; }
    public required string FiltersJson { get; init; }
    public required int RowCount { get; init; }
    public required string FileName { get; init; }
    public required Guid CorrelationId { get; init; }
    public required string RequestedBy { get; init; }
    public required DateTimeOffset GeneratedAt { get; init; }
}
