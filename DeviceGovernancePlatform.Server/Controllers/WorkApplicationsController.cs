using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin/applications")]
public sealed class WorkApplicationsController(IWorkApplicationRegistryService registry) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<WorkApplicationResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<WorkApplicationResponse>>> GetAll(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        return Ok(await registry.GetAllAsync(tenantId, cancellationToken));
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType<WorkApplicationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<WorkApplicationResponse>> GetById(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var application = await registry.GetAsync(tenantId, id, cancellationToken);
        return application is null ? NotFound() : Ok(application);
    }

    [HttpGet("{id:guid}/activity")]
    [ProducesResponseType<IReadOnlyList<WorkApplicationActivityResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<WorkApplicationActivityResponse>>> GetActivity(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var activity = await registry.GetActivityAsync(tenantId, id, cancellationToken);
        return activity is null ? NotFound() : Ok(activity);
    }

    [HttpPost]
    [ProducesResponseType<WorkApplicationResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<WorkApplicationResponse>> Create(
        CreateWorkApplicationRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        if (!IsHttpsAddress(request.WebAddress))
        {
            return BadRequest(new { message = "Enter the full address, for example https://app.company.com." });
        }
        if (!registry.HasValidWorkspaces(request.AllowedWorkspaces))
        {
            return BadRequest(new { message = "Choose one or more valid workspaces." });
        }
        if (await registry.IsAppIdInUseAsync(tenantId, request.AppId.Trim(), null, cancellationToken))
        {
            return Conflict(new { message = "That app ID is already in use for this company." });
        }

        var application = await registry.CreateAsync(tenantId, workspaceId, request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = application.Id }, application);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType<WorkApplicationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<WorkApplicationResponse>> Update(
        Guid id,
        UpdateWorkApplicationRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        if (!IsHttpsAddress(request.WebAddress))
        {
            return BadRequest(new { message = "Enter the full address, for example https://app.company.com." });
        }
        if (!registry.HasValidWorkspaces(request.AllowedWorkspaces))
        {
            return BadRequest(new { message = "Choose one or more valid workspaces." });
        }
        if (await registry.IsAppIdInUseAsync(tenantId, request.AppId.Trim(), id, cancellationToken))
        {
            return Conflict(new { message = "That app ID is already in use for this company." });
        }

        var application = await registry.UpdateAsync(tenantId, workspaceId, id, request, cancellationToken);
        return application is null ? NotFound() : Ok(application);
    }

    [HttpPost("{id:guid}/disable")]
    [ProducesResponseType<WorkApplicationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<WorkApplicationResponse>> Disable(
        Guid id,
        DisableWorkApplicationRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var application = await registry.SetEnabledAsync(
            tenantId, workspaceId, id, false, request.Reason, cancellationToken);
        return application is null ? NotFound() : Ok(application);
    }

    [HttpPost("{id:guid}/enable")]
    [ProducesResponseType<WorkApplicationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<WorkApplicationResponse>> Enable(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var application = await registry.SetEnabledAsync(
            tenantId, workspaceId, id, true, "Enabled by administrator.", cancellationToken);
        return application is null ? NotFound() : Ok(application);
    }

    private static bool IsHttpsAddress(string value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var address)
        && address.Scheme == Uri.UriSchemeHttps
        && !string.IsNullOrWhiteSpace(address.Host);

    private static bool HasScope(Guid tenantId, Guid workspaceId) =>
        tenantId != Guid.Empty && workspaceId != Guid.Empty;

    private BadRequestObjectResult MissingScope() =>
        BadRequest(new { message = "X-Tenant-Id and X-Workspace-Id headers are required." });
}
