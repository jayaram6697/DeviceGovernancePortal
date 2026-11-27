using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin/integrations")]
public sealed class MdmIntegrationsController(
    IMdmIntegrationService integrationService,
    MdmIntegrationPermissionService permissionService,
    IHostEnvironment environment) : ControllerBase
{
    [HttpGet("providers")]
    [ProducesResponseType<MdmIntegrationsResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<MdmIntegrationsResponse>> GetProviders(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return BadRequest(new { message = "Choose a company and workspace." });
        return Ok(await integrationService.GetOverviewAsync(
            tenantId, workspaceId, User, cancellationToken));
    }

    [HttpGet("history")]
    [ProducesResponseType<IReadOnlyList<MdmSyncHistoryResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<MdmSyncHistoryResponse>>> GetHistory(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        [FromQuery] string? outcome,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return BadRequest(new { message = "Choose a company and workspace." });
        return Ok(await integrationService.GetHistoryAsync(
            tenantId, workspaceId, outcome, cancellationToken));
    }

    [HttpPut("{providerId}/connect")]
    [ProducesResponseType<MdmProviderResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<MdmProviderResponse>> Connect(
        string providerId,
        MdmConnectRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!CanManage(tenantId, workspaceId)) return StatusCode(StatusCodes.Status403Forbidden);
        try
        {
            var response = await integrationService.ConnectAsync(
                providerId, tenantId, workspaceId, request, User, cancellationToken);
            return response is null ? NotFound() : Ok(response);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
    }

    [HttpPut("{providerId}/schedule")]
    [ProducesResponseType<MdmProviderResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<MdmProviderResponse>> UpdateSchedule(
        string providerId,
        MdmScheduleRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!CanManage(tenantId, workspaceId)) return StatusCode(StatusCodes.Status403Forbidden);
        try
        {
            var response = await integrationService.UpdateScheduleAsync(
                providerId, tenantId, workspaceId, request.ScheduleMinutes, User, cancellationToken);
            return response is null ? NotFound() : Ok(response);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    [HttpPost("{providerId}/sync")]
    [ProducesResponseType<MdmSyncHistoryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<MdmSyncHistoryResponse>> Sync(
        string providerId,
        MdmSyncRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!CanManage(tenantId, workspaceId)) return StatusCode(StatusCodes.Status403Forbidden);
        if (request.SimulateFailure && !environment.IsDevelopment())
            return StatusCode(StatusCodes.Status403Forbidden);
        try
        {
            var result = await integrationService.SyncAsync(
                providerId, tenantId, workspaceId, request.SimulateFailure, User, cancellationToken);
            return result is null ? NotFound() : Ok(result);
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
    }

    private bool CanManage(Guid tenantId, Guid workspaceId) =>
        HasScope(tenantId, workspaceId)
        && permissionService.CanManageOrUseDevelopmentSimulator(User);

    private static bool HasScope(Guid tenantId, Guid workspaceId) =>
        tenantId != Guid.Empty && workspaceId != Guid.Empty;
}
