using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin")]
public sealed class RemoteCommandsController(
    IRemoteCommandService commandService,
    MdmIntegrationPermissionService permissionService) : ControllerBase
{
    [HttpGet("commands")]
    [ProducesResponseType<IReadOnlyList<RemoteCommandResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RemoteCommandResponse>>> GetHistory(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        [FromQuery] string? status,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        return Ok(await commandService.GetHistoryAsync(
            tenantId, workspaceId, status, from, to, User, cancellationToken));
    }

    [HttpGet("commands/{commandId:guid}")]
    [ProducesResponseType<RemoteCommandResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<RemoteCommandResponse>> GetCommand(
        Guid commandId,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var command = await commandService.GetAsync(
            tenantId, workspaceId, commandId, User, cancellationToken);
        return command is null ? NotFound() : Ok(command);
    }

    [HttpGet("devices/{deviceId:guid}/commands")]
    [ProducesResponseType<IReadOnlyList<RemoteCommandResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<RemoteCommandResponse>>> GetDeviceHistory(
        Guid deviceId,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        return Ok(await commandService.GetDeviceHistoryAsync(
            tenantId, workspaceId, deviceId, User, cancellationToken));
    }

    [HttpPost("devices/{deviceId:guid}/commands")]
    [ProducesResponseType<RemoteCommandResponse>(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RemoteCommandResponse>> RequestCommand(
        Guid deviceId,
        CreateRemoteCommandRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!CanManage(tenantId, workspaceId)) return Forbid();
        try
        {
            var result = await commandService.RequestAsync(
                tenantId, workspaceId, deviceId, request, User, cancellationToken);
            return result is null
                ? NotFound()
                : AcceptedAtAction(nameof(GetCommand), new { commandId = result.Id }, result);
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

    [HttpPost("commands/{commandId:guid}/approve")]
    [ProducesResponseType<RemoteCommandResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RemoteCommandResponse>> ApproveCommand(
        Guid commandId,
        ApproveRemoteCommandRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!CanManage(tenantId, workspaceId)) return Forbid();
        try
        {
            var result = await commandService.ApproveAsync(
                tenantId, workspaceId, commandId, request, User, cancellationToken);
            return result is null ? NotFound() : Ok(result);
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

    private bool CanManage(Guid tenantId, Guid workspaceId) =>
        HasScope(tenantId, workspaceId)
        && permissionService.CanManageOrUseDevelopmentSimulator(User);

    private static bool HasScope(Guid tenantId, Guid workspaceId) =>
        tenantId != Guid.Empty && workspaceId != Guid.Empty;

    private BadRequestObjectResult MissingScope() =>
        BadRequest(new { message = "Choose a company and workspace." });
}
