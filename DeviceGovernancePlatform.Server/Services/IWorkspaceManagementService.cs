using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IWorkspaceManagementService
{
    Task<WorkspaceListResponse> GetWorkspacesAsync(Guid tenantId, bool canManage, CancellationToken cancellationToken);
    Task<WorkspaceSummaryResponse?> CreateWorkspaceAsync(
        Guid tenantId, CreateWorkspaceRequest request, CancellationToken cancellationToken);
    Task<WorkspaceSummaryResponse?> UpdateWorkspaceAsync(
        Guid tenantId, Guid workspaceId, UpdateWorkspaceRequest request, CancellationToken cancellationToken);
}
