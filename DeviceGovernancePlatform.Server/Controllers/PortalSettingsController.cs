using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin/settings")]
public sealed class PortalSettingsController(
    IPortalSettingsService settingsService,
    MdmIntegrationPermissionService permissionService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<PortalSettingsResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PortalSettingsResponse>> GetSettings(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId))
            return BadRequest(new { message = "Choose a company and workspace." });
        return Ok(await settingsService.GetAsync(
            tenantId, workspaceId, CanEdit(), cancellationToken));
    }

    [HttpPut]
    [ProducesResponseType<PortalSettingsResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<PortalSettingsResponse>> UpdateSettings(
        [FromBody] UpdatePortalSettingsRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId))
            return BadRequest(new { message = "Choose a company and workspace." });
        if (!CanEdit()) return Forbid();
        try
        {
            return Ok(await settingsService.UpdateAsync(
                tenantId, workspaceId, request, User, canEdit: true, cancellationToken));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    private bool CanEdit() => permissionService.CanManageOrUseDevelopmentSimulator(User);
    private static bool HasScope(Guid tenantId, Guid workspaceId) =>
        tenantId != Guid.Empty && workspaceId != Guid.Empty;
}
