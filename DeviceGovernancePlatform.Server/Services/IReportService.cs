using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IReportService
{
    Task<IReadOnlyList<ReportExportHistoryResponse>> GetHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        CancellationToken cancellationToken);

    Task<ReportFileResponse> ExportAsync(
        Guid tenantId,
        Guid workspaceId,
        CreateReportExportRequest request,
        CancellationToken cancellationToken);
}
