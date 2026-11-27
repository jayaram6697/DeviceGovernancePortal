using System.Security.Claims;
using System.Text.Json;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin/users")]
public sealed class PortalUsersController(DataContext dataContext) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<PortalUserResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PortalUserResponse>>> GetUsers(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        CancellationToken cancellationToken)
    {
        if (tenantId == Guid.Empty || !CanManageUsers(tenantId)) return Forbid();
        var users = await dataContext.PortalUsers.AsNoTracking()
            .Where(user => user.TenantId == tenantId)
            .OrderBy(user => user.DisplayName)
            .ToListAsync(cancellationToken);
        return Ok(users.Select(Map).ToArray());
    }

    [HttpPost]
    [ProducesResponseType<PortalUserResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PortalUserResponse>> CreateUser(
        [FromBody] CreatePortalUserRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        CancellationToken cancellationToken)
    {
        if (tenantId == Guid.Empty || !CanManageUsers(tenantId)) return Forbid();
        if (!System.Net.Mail.MailAddress.TryCreate(request.Email, out _)
            || string.IsNullOrWhiteSpace(request.DisplayName)
            || string.IsNullOrWhiteSpace(request.Password)
            || request.Password.Length < 12
            || !ValidRole(request.Role)
            || request.WorkspaceIds is null
            || request.WorkspaceIds.Count == 0)
            return BadRequest(new { message = "Enter a name, valid email, password of at least 12 characters, role, and workspace." });

        var email = request.Email.Trim().ToLowerInvariant();
        if (await dataContext.PortalUsers.AnyAsync(user => user.Email == email, cancellationToken))
            return Conflict(new { message = "An account with that email already exists." });

        var assignedWorkspaces = await dataContext.ManagedWorkspaces
            .Where(workspace => workspace.TenantId == tenantId
                && workspace.IsEnabled
                && request.WorkspaceIds.Contains(workspace.Id))
            .Select(workspace => workspace.Id)
            .ToListAsync(cancellationToken);
        if (assignedWorkspaces.Count != request.WorkspaceIds.Distinct().Count())
            return BadRequest(new { message = "Choose workspaces from this company." });

        var now = DateTimeOffset.UtcNow;
        var user = new PortalUserRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            DisplayName = request.DisplayName.Trim(),
            Email = email,
            PasswordHash = "",
            Role = request.Role,
            WorkspaceIdsJson = JsonSerializer.Serialize(assignedWorkspaces),
            IsEnabled = true,
            CreatedAt = now,
            UpdatedAt = now
        };
        user.PasswordHash = new Microsoft.AspNetCore.Identity.PasswordHasher<PortalUserRecord>()
            .HashPassword(user, request.Password);
        dataContext.PortalUsers.Add(user);
        AddAudit(user, "Portal user created", $"Created account for {user.Email}.");
        await dataContext.SaveChangesAsync(cancellationToken);
        return Created($"/api/v1/admin/users/{user.Id}", Map(user));
    }

    [HttpPut("{userId:guid}")]
    [ProducesResponseType<PortalUserResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PortalUserResponse>> UpdateUser(
        Guid userId,
        [FromBody] UpdatePortalUserRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        CancellationToken cancellationToken)
    {
        if (tenantId == Guid.Empty || !CanManageUsers(tenantId)) return Forbid();
        if (!ValidRole(request.Role) || string.IsNullOrWhiteSpace(request.DisplayName)
            || request.WorkspaceIds is null || request.WorkspaceIds.Count == 0)
            return BadRequest(new { message = "Enter a name, valid role, and at least one workspace." });
        var user = await dataContext.PortalUsers.SingleOrDefaultAsync(
            item => item.Id == userId && item.TenantId == tenantId, cancellationToken);
        if (user is null) return NotFound();
        var workspaces = await dataContext.ManagedWorkspaces
            .Where(workspace => workspace.TenantId == tenantId
                && workspace.IsEnabled && request.WorkspaceIds.Contains(workspace.Id))
            .Select(workspace => workspace.Id)
            .ToListAsync(cancellationToken);
        if (workspaces.Count != request.WorkspaceIds.Distinct().Count())
            return BadRequest(new { message = "Choose workspaces from this company." });
        if (user.Id == CurrentUserId() && (!request.IsEnabled || request.Role != "SystemAdmin"))
            return BadRequest(new { message = "You cannot remove your own administrator access." });

        user.DisplayName = request.DisplayName.Trim();
        user.Role = request.Role;
        user.WorkspaceIdsJson = JsonSerializer.Serialize(workspaces);
        user.IsEnabled = request.IsEnabled;
        user.UpdatedAt = DateTimeOffset.UtcNow;
        AddAudit(user, "Portal user updated", $"Updated access for {user.Email}.");
        await dataContext.SaveChangesAsync(cancellationToken);
        return Ok(Map(user));
    }

    private bool CanManageUsers(Guid tenantId) =>
        User.IsInRole("SystemAdmin")
        && tenantId != Guid.Empty;

    private Guid CurrentUserId() =>
        Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId) ? userId : Guid.Empty;

    private void AddAudit(PortalUserRecord user, string action, string reason) =>
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = user.TenantId,
            WorkspaceId = JsonSerializer.Deserialize<Guid[]>(user.WorkspaceIdsJson)?.FirstOrDefault() ?? Guid.Empty,
            CorrelationId = Guid.NewGuid(),
            OccurredAt = DateTimeOffset.UtcNow,
            ActorUserId = CurrentUserId(),
            ActorDisplayName = User.Identity?.Name ?? "Portal administrator",
            ActorRole = User.FindFirstValue(ClaimTypes.Role) ?? "SystemAdmin",
            Action = action,
            TargetType = "Portal user",
            TargetId = user.Id,
            TargetDisplayName = user.Email,
            Outcome = "Success",
            Reason = reason
        });

    private static bool ValidRole(string role) =>
        role is "WorkspaceAdmin" or "Auditor";

    private static PortalUserResponse Map(PortalUserRecord user) =>
        new(user.Id, user.TenantId, user.DisplayName, user.Email, user.Role,
            JsonSerializer.Deserialize<Guid[]>(user.WorkspaceIdsJson) ?? [], user.IsEnabled);
}
