using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin/workspaces")]
public sealed class WorkspacesController(
    IWorkspaceManagementService workspaceService,
    MdmIntegrationPermissionService permissionService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<WorkspaceListResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<WorkspaceListResponse>> GetWorkspaces(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        CancellationToken cancellationToken)
    {
        if (tenantId == Guid.Empty) return BadRequest(new { message = "Choose a company." });
        var response = await workspaceService.GetWorkspacesAsync(
            tenantId, permissionService.CanManageOrUseDevelopmentSimulator(User), cancellationToken);
        if (!User.IsInRole("SystemAdmin"))
        {
            var assignedWorkspaceIds = User.Claims
                .Where(claim => claim.Type == "workspace_id")
                .Select(claim => Guid.TryParse(claim.Value, out var workspaceId) ? workspaceId : Guid.Empty)
                .Where(workspaceId => workspaceId != Guid.Empty)
                .ToHashSet();
            response = response with
            {
                Workspaces = response.Workspaces
                    .Where(workspace => assignedWorkspaceIds.Contains(workspace.Id))
                    .ToArray()
            };
        }
        return Ok(response);
    }

    [HttpPost]
    [ProducesResponseType<WorkspaceSummaryResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<WorkspaceSummaryResponse>> CreateWorkspace(
        [FromBody] CreateWorkspaceRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        CancellationToken cancellationToken)
    {
        if (!CanManage()) return Forbid();
        if (tenantId == Guid.Empty) return BadRequest(new { message = "Choose a company." });
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 80)
            return BadRequest(new { message = "Enter a workspace name of 1 to 80 characters." });
        try
        {
            var workspace = await workspaceService.CreateWorkspaceAsync(tenantId, request, cancellationToken);
            return Created("/api/v1/admin/workspaces", workspace);
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
    }

    [HttpPut("{workspaceId:guid}")]
    [ProducesResponseType<WorkspaceSummaryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<WorkspaceSummaryResponse>> UpdateWorkspace(
        Guid workspaceId,
        [FromBody] UpdateWorkspaceRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        CancellationToken cancellationToken)
    {
        if (!CanManage()) return Forbid();
        if (tenantId == Guid.Empty) return BadRequest(new { message = "Choose a company." });
        if (workspaceId == Guid.Empty || string.IsNullOrWhiteSpace(request.Name)
            || request.Name.Trim().Length > 80)
            return BadRequest(new { message = "Enter a workspace name of 1 to 80 characters." });
        try
        {
            var workspace = await workspaceService.UpdateWorkspaceAsync(
                tenantId, workspaceId, request, cancellationToken);
            return workspace is null ? NotFound() : Ok(workspace);
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
    }

    private bool CanManage() => permissionService.CanManageOrUseDevelopmentSimulator(User);
}
