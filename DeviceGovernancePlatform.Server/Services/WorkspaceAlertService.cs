using System.Security.Claims;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class WorkspaceAlertService(DataContext dataContext) : IWorkspaceAlertService
{
    private static readonly Guid DevelopmentActorId =
        Guid.Parse("99999999-9999-4999-8999-999999999999");

    public async Task<WorkspaceAlertListResponse> GetAlertsAsync(
        Guid tenantId,
        Guid workspaceId,
        string? status,
        string? alertType,
        CancellationToken cancellationToken)
    {
        await RefreshAlertsAsync(tenantId, workspaceId, cancellationToken);
        var all = dataContext.WorkspaceAlertRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId);
        var totalCount = await all.CountAsync(cancellationToken);
        var unreadCount = await all.CountAsync(item => item.Status == "Active", cancellationToken);
        if (!string.IsNullOrWhiteSpace(status) && status != "All")
        {
            all = all.Where(item => item.Status == status);
        }
        if (!string.IsNullOrWhiteSpace(alertType) && alertType != "All")
        {
            all = all.Where(item => item.AlertType == alertType);
        }
        var records = await all
            .OrderBy(item => item.Status == "Active" ? 0 : item.Status == "Acknowledged" ? 1 : 2)
            .ThenByDescending(item => item.OccurredAt)
            .Take(250)
            .ToListAsync(cancellationToken);
        return new WorkspaceAlertListResponse(records.Select(Map).ToArray(), totalCount, unreadCount);
    }

    public async Task<WorkspaceAlertResponse?> AcknowledgeAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid alertId,
        string reason,
        CancellationToken cancellationToken)
    {
        var alert = await dataContext.WorkspaceAlertRecords.SingleOrDefaultAsync(item =>
            item.Id == alertId && item.TenantId == tenantId && item.WorkspaceId == workspaceId,
            cancellationToken);
        if (alert is null) return null;
        if (alert.Status == "Active")
        {
            var now = DateTimeOffset.UtcNow;
            var updated = alert with { Status = "Acknowledged", AcknowledgedAt = now, UpdatedAt = now };
            SetMutableValues(alert, updated);
            AddAudit(updated, "Alert acknowledged", reason);
            await dataContext.SaveChangesAsync(cancellationToken);
            alert = updated;
        }
        return Map(alert);
    }

    public async Task<int> AcknowledgeAllAsync(
        Guid tenantId,
        Guid workspaceId,
        string reason,
        CancellationToken cancellationToken)
    {
        var alerts = await dataContext.WorkspaceAlertRecords
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId && item.Status == "Active")
            .ToListAsync(cancellationToken);
        if (alerts.Count == 0) return 0;
        var now = DateTimeOffset.UtcNow;
        var correlationId = Guid.NewGuid();
        foreach (var alert in alerts)
        {
            var updated = alert with { Status = "Acknowledged", AcknowledgedAt = now, UpdatedAt = now };
            SetMutableValues(alert, updated);
            AddAudit(updated, "Alerts acknowledged", reason, correlationId);
        }
        await dataContext.SaveChangesAsync(cancellationToken);
        return alerts.Count;
    }

    private async Task RefreshAlertsAsync(
        Guid tenantId,
        Guid workspaceId,
        CancellationToken cancellationToken)
    {
        var devices = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var auditEvents = await dataContext.AuditRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId
                && (item.Outcome == "Denied" || item.Outcome == "Review" || item.Outcome == "Failure"))
            .OrderByDescending(item => item.OccurredAt)
            .Take(25)
            .ToListAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;
        var candidates = new List<WorkspaceAlertRecord>();
        foreach (var device in devices)
        {
            if (device.ApprovalState == DeviceApprovalState.Pending)
            {
                candidates.Add(Create(
                    tenantId, workspaceId, $"approval:{device.Id}", "Approval",
                    "Approval required",
                    $"{device.DeviceName} · {device.OwnerDisplayName} is waiting for approval.",
                    device.Id, $"{device.DisplayId} · {device.DeviceName}", now));
            }
            if (device.ComplianceState != DeviceComplianceState.Compliant)
            {
                candidates.Add(Create(
                    tenantId, workspaceId, $"compliance:{device.Id}", "Compliance",
                    "Device security needs review",
                    $"{device.DeviceName} is {device.ComplianceState.ToString().ToLowerInvariant()}.",
                    device.Id, $"{device.DisplayId} · {device.DeviceName}", now));
            }
            var lastSync = device.LastUsedSignals.LastMdmCloudSyncAt;
            if (lastSync is null || now - lastSync.Value > TimeSpan.FromHours(1))
            {
                candidates.Add(Create(
                    tenantId, workspaceId, $"stale-sync:{device.Id}", "Device data",
                    "Device data needs an update",
                    lastSync is null
                        ? $"{device.DeviceName} has not synced yet."
                        : $"{device.DeviceName} has not synced in over an hour.",
                    device.Id, $"{device.DisplayId} · {device.DeviceName}", now));
            }
        }
        foreach (var audit in auditEvents)
        {
            candidates.Add(Create(
                tenantId, workspaceId, $"audit:{audit.Id}", "Activity",
                "Activity needs review",
                $"{audit.Action} · {audit.TargetDisplayName}",
                audit.TargetId, audit.TargetDisplayName, audit.OccurredAt, audit.CorrelationId));
        }

        var existing = await dataContext.WorkspaceAlertRecords
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var existingByFingerprint = existing.ToDictionary(item => item.Fingerprint, StringComparer.Ordinal);
        var candidateFingerprints = candidates.Select(item => item.Fingerprint).ToHashSet(StringComparer.Ordinal);
        foreach (var alert in existing.Where(item => item.Status != "Resolved" && !candidateFingerprints.Contains(item.Fingerprint)))
        {
            var resolved = alert with { Status = "Resolved", UpdatedAt = now };
            SetMutableValues(alert, resolved);
            AddAudit(resolved, "Alert resolved", "The condition is no longer active.", resolved.CorrelationId);
        }

        foreach (var candidate in candidates)
        {
            if (!existingByFingerprint.TryGetValue(candidate.Fingerprint, out var current))
            {
                dataContext.WorkspaceAlertRecords.Add(candidate);
                AddAudit(candidate, "Alert created", candidate.Description, candidate.CorrelationId);
                continue;
            }
            if (current.Status == "Resolved")
            {
                SetMutableValues(current, candidate);
                AddAudit(candidate, "Alert reopened", candidate.Description, candidate.CorrelationId);
            }
            else if (current.Title != candidate.Title || current.Description != candidate.Description)
            {
                SetMutableValues(current, current with
                {
                    Title = candidate.Title,
                    Description = candidate.Description,
                    UpdatedAt = now
                });
            }
        }
        if (dataContext.ChangeTracker.HasChanges())
        {
            await dataContext.SaveChangesAsync(cancellationToken);
        }
    }

    private void SetMutableValues(WorkspaceAlertRecord tracked, WorkspaceAlertRecord updated)
    {
        dataContext.Entry(tracked).CurrentValues.SetValues(new
        {
            updated.TenantId,
            updated.WorkspaceId,
            updated.Fingerprint,
            updated.AlertType,
            updated.Title,
            updated.Description,
            updated.TargetId,
            updated.TargetDisplayName,
            updated.Status,
            updated.OccurredAt,
            updated.AcknowledgedAt,
            updated.CorrelationId,
            updated.UpdatedAt
        });
    }

    private static WorkspaceAlertRecord Create(
        Guid tenantId,
        Guid workspaceId,
        string fingerprint,
        string alertType,
        string title,
        string description,
        Guid? targetId,
        string targetDisplayName,
        DateTimeOffset occurredAt,
        Guid? correlationId = null) =>
        new()
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            Fingerprint = fingerprint,
            AlertType = alertType,
            Title = title,
            Description = description,
            TargetId = targetId,
            TargetDisplayName = targetDisplayName,
            Status = "Active",
            OccurredAt = occurredAt,
            AcknowledgedAt = null,
            CorrelationId = correlationId ?? Guid.NewGuid(),
            UpdatedAt = DateTimeOffset.UtcNow
        };

    private void AddAudit(
        WorkspaceAlertRecord alert,
        string action,
        string reason,
        Guid? correlationId = null)
    {
        var now = DateTimeOffset.UtcNow;
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = alert.TenantId,
            WorkspaceId = alert.WorkspaceId,
            CorrelationId = correlationId ?? Guid.NewGuid(),
            OccurredAt = now,
            ActorUserId = DevelopmentActorId,
            ActorDisplayName = "Customer IT Admin",
            ActorRole = "Customer Admin",
            Action = action,
            TargetType = "Alert",
            TargetId = alert.Id,
            TargetDisplayName = alert.Title,
            Outcome = "Success",
            Reason = reason
        });
    }

    private static WorkspaceAlertResponse Map(WorkspaceAlertRecord record) =>
        new(
            record.Id,
            record.AlertType,
            record.Title,
            record.Description,
            record.OccurredAt,
            record.TargetId,
            record.TargetDisplayName,
            record.Status,
            record.CorrelationId);
}
