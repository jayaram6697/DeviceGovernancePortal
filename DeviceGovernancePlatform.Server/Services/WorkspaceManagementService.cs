using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class WorkspaceManagementService(DataContext dataContext) : IWorkspaceManagementService
{
    private static readonly Guid DevelopmentActorId =
        Guid.Parse("00000000-0000-4000-8000-000000000099");

    public async Task<WorkspaceListResponse> GetWorkspacesAsync(
        Guid tenantId,
        bool canManage,
        CancellationToken cancellationToken)
    {
        var workspaces = await dataContext.ManagedWorkspaces
            .AsNoTracking()
            .Where(workspace => workspace.TenantId == tenantId)
            .OrderBy(workspace => workspace.Name)
            .ToListAsync(cancellationToken);
        var counts = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(device => device.TenantId == tenantId)
            .GroupBy(device => device.WorkspaceId)
            .Select(group => new
            {
                WorkspaceId = group.Key,
                DeviceCount = group.Count(),
                PeopleCount = group.Select(device => device.OwnerEmail).Distinct().Count()
            })
            .ToDictionaryAsync(group => group.WorkspaceId, cancellationToken);

        return new WorkspaceListResponse(workspaces.Select(workspace =>
        {
            counts.TryGetValue(workspace.Id, out var count);
            return Map(workspace, count?.DeviceCount ?? 0, count?.PeopleCount ?? 0);
        }).ToArray(), canManage);
    }

    public async Task<WorkspaceSummaryResponse?> CreateWorkspaceAsync(
        Guid tenantId,
        CreateWorkspaceRequest request,
        CancellationToken cancellationToken)
    {
        var name = request.Name.Trim();
        if (await dataContext.ManagedWorkspaces.AnyAsync(
                workspace => workspace.TenantId == tenantId && workspace.Name == name,
                cancellationToken))
        {
            throw new InvalidOperationException("A workspace with that name already exists.");
        }

        var now = DateTimeOffset.UtcNow;
        var workspace = new ManagedWorkspaceRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Name = name,
            Description = request.Description.Trim(),
            IsEnabled = true,
            CreatedAt = now,
            UpdatedAt = now
        };
        dataContext.ManagedWorkspaces.Add(workspace);
        AddAudit(workspace, "Workspace created", $"Created workspace {name}.");
        await dataContext.SaveChangesAsync(cancellationToken);
        return Map(workspace, 0, 0);
    }

    public async Task<WorkspaceSummaryResponse?> UpdateWorkspaceAsync(
        Guid tenantId,
        Guid workspaceId,
        UpdateWorkspaceRequest request,
        CancellationToken cancellationToken)
    {
        var workspace = await dataContext.ManagedWorkspaces
            .SingleOrDefaultAsync(
                item => item.TenantId == tenantId && item.Id == workspaceId,
                cancellationToken);
        if (workspace is null) return null;

        var name = request.Name.Trim();
        if (await dataContext.ManagedWorkspaces.AnyAsync(
                item => item.TenantId == tenantId && item.Id != workspaceId && item.Name == name,
                cancellationToken))
        {
            throw new InvalidOperationException("A workspace with that name already exists.");
        }

        var wasEnabled = workspace.IsEnabled;
        workspace.Name = name;
        workspace.Description = request.Description.Trim();
        workspace.IsEnabled = request.IsEnabled;
        workspace.UpdatedAt = DateTimeOffset.UtcNow;
        var action = wasEnabled == workspace.IsEnabled ? "Workspace updated"
            : workspace.IsEnabled ? "Workspace enabled" : "Workspace disabled";
        AddAudit(workspace, action, $"Updated workspace {name}.");
        await dataContext.SaveChangesAsync(cancellationToken);

        var counts = await dataContext.DeviceMasterRecords
            .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
            .GroupBy(device => device.WorkspaceId)
            .Select(group => new
            {
                DeviceCount = group.Count(),
                PeopleCount = group.Select(device => device.OwnerEmail).Distinct().Count()
            })
            .SingleOrDefaultAsync(cancellationToken);
        return Map(workspace, counts?.DeviceCount ?? 0, counts?.PeopleCount ?? 0);
    }

    private static WorkspaceSummaryResponse Map(
        ManagedWorkspaceRecord workspace,
        int deviceCount,
        int peopleCount) =>
        new(workspace.Id, workspace.Name, workspace.Description, workspace.IsEnabled,
            deviceCount, peopleCount, workspace.CreatedAt, workspace.UpdatedAt);

    private void AddAudit(ManagedWorkspaceRecord workspace, string action, string reason)
    {
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = workspace.TenantId,
            WorkspaceId = workspace.Id,
            CorrelationId = Guid.NewGuid(),
            OccurredAt = DateTimeOffset.UtcNow,
            ActorUserId = DevelopmentActorId,
            ActorDisplayName = "Customer IT Admin",
            ActorRole = "Customer Admin",
            Action = action,
            TargetType = "Workspace",
            TargetId = workspace.Id,
            TargetDisplayName = workspace.Name,
            Outcome = "Success",
            Reason = reason
        });
    }
}
