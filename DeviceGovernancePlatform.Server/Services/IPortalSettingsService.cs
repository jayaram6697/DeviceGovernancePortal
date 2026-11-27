using System.Security.Claims;
using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IPortalSettingsService
{
    Task<PortalSettingsRecord> GetRecordAsync(Guid tenantId, Guid workspaceId, CancellationToken cancellationToken);
    Task<PortalSettingsResponse> GetAsync(
        Guid tenantId, Guid workspaceId, bool canEdit, CancellationToken cancellationToken);
    Task<PortalSettingsResponse> UpdateAsync(
        Guid tenantId,
        Guid workspaceId,
        UpdatePortalSettingsRequest request,
        ClaimsPrincipal actor,
        bool canEdit,
        CancellationToken cancellationToken);
}
