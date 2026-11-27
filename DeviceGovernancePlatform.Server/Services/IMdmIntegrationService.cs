using System.Security.Claims;
using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IMdmIntegrationService
{
    Task<MdmIntegrationsResponse> GetOverviewAsync(
        Guid tenantId,
        Guid workspaceId,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<MdmSyncHistoryResponse>> GetHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        string? outcome,
        CancellationToken cancellationToken);

    Task<MdmProviderResponse?> ConnectAsync(
        string providerId,
        Guid tenantId,
        Guid workspaceId,
        MdmConnectRequest request,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task<MdmProviderResponse?> UpdateScheduleAsync(
        string providerId,
        Guid tenantId,
        Guid workspaceId,
        int scheduleMinutes,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task<MdmSyncHistoryResponse?> SyncAsync(
        string providerId,
        Guid tenantId,
        Guid workspaceId,
        bool simulateFailure,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);
}
