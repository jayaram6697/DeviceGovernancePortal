using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin/alerts")]
public sealed class WorkspaceAlertsController(IWorkspaceAlertService alertService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<WorkspaceAlertListResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<WorkspaceAlertListResponse>> GetAlerts(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        [FromQuery] string? status,
        [FromQuery] string? alertType,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return BadRequest(new { message = "Choose a company and workspace." });
        return Ok(await alertService.GetAlertsAsync(
            tenantId, workspaceId, status, alertType, cancellationToken));
    }

    [HttpPost("{alertId:guid}/acknowledge")]
    [ProducesResponseType<WorkspaceAlertResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<WorkspaceAlertResponse>> Acknowledge(
        Guid alertId,
        [FromBody] AcknowledgeWorkspaceAlertRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return BadRequest(new { message = "Choose a company and workspace." });
        if (string.IsNullOrWhiteSpace(request.Reason))
        {
            return BadRequest(new { message = "Enter a reason for acknowledging this alert." });
        }
        var result = await alertService.AcknowledgeAsync(
            tenantId, workspaceId, alertId, request.Reason.Trim(), cancellationToken);
        return result is null ? NotFound() : Ok(result);
    }

    [HttpPost("acknowledge-all")]
    [ProducesResponseType<AcknowledgeWorkspaceAlertsResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<AcknowledgeWorkspaceAlertsResponse>> AcknowledgeAll(
        [FromBody] AcknowledgeWorkspaceAlertRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return BadRequest(new { message = "Choose a company and workspace." });
        if (string.IsNullOrWhiteSpace(request.Reason))
        {
            return BadRequest(new { message = "Enter a reason for acknowledging these alerts." });
        }
        var acknowledged = await alertService.AcknowledgeAllAsync(
            tenantId, workspaceId, request.Reason.Trim(), cancellationToken);
        return Ok(new AcknowledgeWorkspaceAlertsResponse(acknowledged));
    }

    private static bool HasScope(Guid tenantId, Guid workspaceId) =>
        tenantId != Guid.Empty && workspaceId != Guid.Empty;
}

/// <summary>Reason for acknowledging one or more workspace alerts.</summary>
public sealed record AcknowledgeWorkspaceAlertRequest(string Reason);

/// <summary>Number of alerts changed by a bulk acknowledgement.</summary>
public sealed record AcknowledgeWorkspaceAlertsResponse(int AcknowledgedCount);
