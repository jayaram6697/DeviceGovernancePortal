using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IWorkApplicationRegistryService
{
    Task<IReadOnlyList<WorkApplicationResponse>> GetAllAsync(Guid tenantId, CancellationToken cancellationToken);
    Task<WorkApplicationResponse?> GetAsync(Guid tenantId, Guid id, CancellationToken cancellationToken);
    Task<IReadOnlyList<WorkApplicationActivityResponse>?> GetActivityAsync(
        Guid tenantId,
        Guid id,
        CancellationToken cancellationToken);
    Task<bool> IsAppIdInUseAsync(
        Guid tenantId,
        string appId,
        Guid? exceptId,
        CancellationToken cancellationToken);
    bool HasValidWorkspaces(IReadOnlyList<string> workspaces);
    Task<WorkApplicationResponse> CreateAsync(
        Guid tenantId,
        Guid workspaceId,
        CreateWorkApplicationRequest request,
        CancellationToken cancellationToken);
    Task<WorkApplicationResponse?> UpdateAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid id,
        UpdateWorkApplicationRequest request,
        CancellationToken cancellationToken);
    Task<WorkApplicationResponse?> SetEnabledAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid id,
        bool isEnabled,
        string reason,
        CancellationToken cancellationToken);
}
