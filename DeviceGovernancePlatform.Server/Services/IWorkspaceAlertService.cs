using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IWorkspaceAlertService
{
    Task<WorkspaceAlertListResponse> GetAlertsAsync(
        Guid tenantId,
        Guid workspaceId,
        string? status,
        string? alertType,
        CancellationToken cancellationToken);

    Task<WorkspaceAlertResponse?> AcknowledgeAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid alertId,
        string reason,
        CancellationToken cancellationToken);

    Task<int> AcknowledgeAllAsync(
        Guid tenantId,
        Guid workspaceId,
        string reason,
        CancellationToken cancellationToken);
}
