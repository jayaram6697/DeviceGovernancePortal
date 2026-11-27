using System.Text.Json;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class WorkApplicationRegistryService(DataContext dataContext) : IWorkApplicationRegistryService
{
    private static readonly Guid DemoActorId = Guid.Parse("99999999-9999-4999-8999-999999999999");
    private static readonly Dictionary<string, Guid> WorkspaceIds = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Production"] = InMemoryDeviceGovernanceStore.ProductionWorkspaceId,
        ["Engineering"] = InMemoryDeviceGovernanceStore.EngineeringWorkspaceId,
        ["Corporate"] = InMemoryDeviceGovernanceStore.CorporateWorkspaceId
    };

    private static readonly Dictionary<Guid, string> WorkspaceNames =
        WorkspaceIds.ToDictionary(pair => pair.Value, pair => pair.Key);

    public async Task<IReadOnlyList<WorkApplicationResponse>> GetAllAsync(
        Guid tenantId,
        CancellationToken cancellationToken)
    {
        var records = await dataContext.WorkApplications
            .AsNoTracking()
            .Where(application => application.TenantId == tenantId)
            .OrderBy(application => application.Name)
            .ToListAsync(cancellationToken);
        var usageCounts = await GetUsageCountsAsync(tenantId, records, cancellationToken);
        return records.Select(application => ToResponse(application, usageCounts[application.Id])).ToArray();
    }

    public async Task<WorkApplicationResponse?> GetAsync(
        Guid tenantId,
        Guid id,
        CancellationToken cancellationToken)
    {
        var application = await dataContext.WorkApplications
            .AsNoTracking()
            .SingleOrDefaultAsync(
                record => record.TenantId == tenantId && record.Id == id,
                cancellationToken);
        if (application is null) return null;
        var usageCounts = await GetUsageCountsAsync(tenantId, [application], cancellationToken);
        return ToResponse(application, usageCounts[application.Id]);
    }

    public async Task<IReadOnlyList<WorkApplicationActivityResponse>?> GetActivityAsync(
        Guid tenantId,
        Guid id,
        CancellationToken cancellationToken)
    {
        var application = await dataContext.WorkApplications
            .AsNoTracking()
            .SingleOrDefaultAsync(
                record => record.TenantId == tenantId && record.Id == id,
                cancellationToken);
        if (application is null) return null;

        var auditRecords = await dataContext.AuditRecords
            .AsNoTracking()
            .Where(record =>
                record.TenantId == tenantId
                && record.TargetType == "Application"
                && record.TargetId == application.Id)
            .OrderByDescending(record => record.OccurredAt)
            .Take(10)
            .Select(record => new
            {
                record.Id,
                record.Action,
                record.Reason,
                record.OccurredAt
            })
            .ToListAsync(cancellationToken);
        var activity = auditRecords
            .Select(record => new WorkApplicationActivityResponse(
                record.Id.ToString("N"),
                "Application change",
                $"{record.Action}: {record.Reason}",
                record.OccurredAt,
                "Governance portal"))
            .ToList();

        var since = DateTimeOffset.UtcNow.AddDays(-30);
        var recentDeviceUse = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(device =>
                device.TenantId == tenantId
                && device.LastUsedSignals.LastSessionStartAt >= since
                && device.LastUsedSignals.LastSessionStartSource == application.Name)
            .Select(device => new
            {
                device.Id,
                device.DisplayId,
                device.LastUsedSignals.LastSessionStartAt
            })
            .ToListAsync(cancellationToken);

        activity.AddRange(recentDeviceUse
            .Where(device => device.LastSessionStartAt.HasValue)
            .Select(device => new WorkApplicationActivityResponse(
                $"device-{device.Id:N}",
                "Work app used",
                $"{device.DisplayId} used {application.Name}.",
                device.LastSessionStartAt!.Value,
                "Work app")));

        return activity
            .OrderByDescending(item => item.OccurredAt)
            .Take(10)
            .ToArray();
    }

    public Task<bool> IsAppIdInUseAsync(
        Guid tenantId,
        string appId,
        Guid? exceptId,
        CancellationToken cancellationToken) =>
        dataContext.WorkApplications.AnyAsync(
            application => application.TenantId == tenantId
                && application.AppId == appId
                && (!exceptId.HasValue || application.Id != exceptId.Value),
            cancellationToken);

    public bool HasValidWorkspaces(IReadOnlyList<string> workspaces) =>
        workspaces.Count > 0
        && workspaces.All(workspace => WorkspaceIds.ContainsKey(workspace))
        && workspaces.Distinct(StringComparer.OrdinalIgnoreCase).Count() == workspaces.Count;

    public async Task<WorkApplicationResponse> CreateAsync(
        Guid tenantId,
        Guid workspaceId,
        CreateWorkApplicationRequest request,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var application = new WorkApplicationRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Name = request.Name.Trim(),
            WebAddress = request.WebAddress.Trim(),
            AppId = request.AppId.Trim(),
            AllowedWorkspaceIds = SerializeWorkspaceIds(request.AllowedWorkspaces),
            ApiScopes = SerializeScopes(request.ApiScopes),
            IsEnabled = true,
            CreatedAt = now,
            UpdatedAt = now
        };
        dataContext.WorkApplications.Add(application);
        AddAuditRecord(tenantId, workspaceId, application, "Application registered", "Application registered.");
        await dataContext.SaveChangesAsync(cancellationToken);
        return ToResponse(application, 0);
    }

    public async Task<WorkApplicationResponse?> UpdateAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid id,
        UpdateWorkApplicationRequest request,
        CancellationToken cancellationToken)
    {
        var existing = await dataContext.WorkApplications.SingleOrDefaultAsync(
            application => application.TenantId == tenantId && application.Id == id,
            cancellationToken);
        if (existing is null) return null;

        var updated = existing with
        {
            Name = request.Name.Trim(),
            WebAddress = request.WebAddress.Trim(),
            AppId = request.AppId.Trim(),
            AllowedWorkspaceIds = SerializeWorkspaceIds(request.AllowedWorkspaces),
            ApiScopes = SerializeScopes(request.ApiScopes),
            UpdatedAt = DateTimeOffset.UtcNow
        };
        dataContext.Entry(existing).State = EntityState.Detached;
        dataContext.WorkApplications.Update(updated);
        AddAuditRecord(tenantId, workspaceId, updated, "Application updated", "Application details updated.");
        await dataContext.SaveChangesAsync(cancellationToken);

        var usageCounts = await GetUsageCountsAsync(tenantId, [updated], cancellationToken);
        return ToResponse(updated, usageCounts[updated.Id]);
    }

    public async Task<WorkApplicationResponse?> SetEnabledAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid id,
        bool isEnabled,
        string reason,
        CancellationToken cancellationToken)
    {
        var existing = await dataContext.WorkApplications.SingleOrDefaultAsync(
            application => application.TenantId == tenantId && application.Id == id,
            cancellationToken);
        if (existing is null) return null;

        var updated = existing with { IsEnabled = isEnabled, UpdatedAt = DateTimeOffset.UtcNow };
        dataContext.Entry(existing).State = EntityState.Detached;
        dataContext.WorkApplications.Update(updated);
        var action = isEnabled ? "Application enabled" : "Application disabled";
        AddAuditRecord(tenantId, workspaceId, updated, action, reason.Trim());
        await dataContext.SaveChangesAsync(cancellationToken);

        var usageCounts = await GetUsageCountsAsync(tenantId, [updated], cancellationToken);
        return ToResponse(updated, usageCounts[updated.Id]);
    }

    private async Task<Dictionary<Guid, int>> GetUsageCountsAsync(
        Guid tenantId,
        IReadOnlyList<WorkApplicationRecord> applications,
        CancellationToken cancellationToken)
    {
        var since = DateTimeOffset.UtcNow.AddDays(-30);
        var devices = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(device => device.TenantId == tenantId
                && device.LastUsedSignals.LastSessionStartAt >= since)
            .Select(device => new
            {
                device.Id,
                device.LastUsedSignals.LastSessionStartSource
            })
            .ToListAsync(cancellationToken);

        return applications.ToDictionary(
            application => application.Id,
            application => devices
                .Where(device => string.Equals(
                    device.LastSessionStartSource,
                    application.Name,
                    StringComparison.OrdinalIgnoreCase))
                .Select(device => device.Id)
                .Distinct()
                .Count());
    }

    private static WorkApplicationResponse ToResponse(WorkApplicationRecord application, int devicesUsed) =>
        new(
            application.Id,
            $"APP-{application.Id.ToString("N")[^6..].ToUpperInvariant()}",
            application.Name,
            application.WebAddress,
            application.AppId,
            DeserializeWorkspaceIds(application.AllowedWorkspaceIds)
                .Where(WorkspaceNames.ContainsKey)
                .Select(workspaceId => WorkspaceNames[workspaceId])
                .ToArray(),
            DeserializeScopes(application.ApiScopes),
            application.IsEnabled,
            devicesUsed,
            application.CreatedAt.ToUniversalTime(),
            application.UpdatedAt.ToUniversalTime());

    private static string SerializeWorkspaceIds(IEnumerable<string> workspaces) =>
        string.Join(';', workspaces.Select(workspace => WorkspaceIds[workspace]));

    private static IReadOnlyList<Guid> DeserializeWorkspaceIds(string value) =>
        value.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(Guid.Parse)
            .ToArray();

    private static string SerializeScopes(IEnumerable<string> scopes) =>
        JsonSerializer.Serialize(scopes
            .Select(scope => scope.Trim())
            .Where(scope => !string.IsNullOrWhiteSpace(scope))
            .Distinct(StringComparer.Ordinal)
            .ToArray());

    private static IReadOnlyList<string> DeserializeScopes(string value) =>
        JsonSerializer.Deserialize<string[]>(value) ?? [];

    private void AddAuditRecord(
        Guid tenantId,
        Guid workspaceId,
        WorkApplicationRecord application,
        string action,
        string reason)
    {
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = Guid.NewGuid(),
            OccurredAt = DateTimeOffset.UtcNow,
            ActorUserId = DemoActorId,
            ActorDisplayName = "Customer IT Administrator",
            ActorRole = "Customer Admin",
            Action = action,
            TargetType = "Application",
            TargetId = application.Id,
            TargetDisplayName = application.Name,
            Outcome = "Success",
            Reason = reason
        });
    }
}
