using System.Security.Claims;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class RemoteCommandService(
    DataContext dataContext,
    IRemoteCommandProviderAdapter providerAdapter,
    IRemoteCommandQueue queue,
    IPortalSettingsService settingsService,
    IHostEnvironment environment) : IRemoteCommandService
{
    private static readonly Guid DevelopmentActorId =
        Guid.Parse("99999999-9999-4999-8999-999999999999");

    public async Task<IReadOnlyList<RemoteCommandResponse>> GetHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        string? status,
        DateTimeOffset? from,
        DateTimeOffset? to,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var query = dataContext.RemoteCommandRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId);
        if (!string.IsNullOrWhiteSpace(status) && status != "All")
        {
            query = query.Where(item => item.Status == status);
        }
        if (from is not null) query = query.Where(item => item.RequestedAt >= from);
        if (to is not null) query = query.Where(item => item.RequestedAt < to);

        var commands = await query
            .OrderByDescending(item => item.RequestedAt)
            .Take(250)
            .ToListAsync(cancellationToken);
        return await MapResponsesAsync(commands, actor, cancellationToken);
    }

    public async Task<IReadOnlyList<RemoteCommandResponse>> GetDeviceHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid deviceId,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var commands = await dataContext.RemoteCommandRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId
                && item.WorkspaceId == workspaceId
                && item.DeviceId == deviceId)
            .OrderByDescending(item => item.RequestedAt)
            .Take(100)
            .ToListAsync(cancellationToken);
        return await MapResponsesAsync(commands, actor, cancellationToken);
    }

    public async Task<RemoteCommandResponse?> GetAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid commandId,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var command = await dataContext.RemoteCommandRecords
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == commandId
                && item.TenantId == tenantId
                && item.WorkspaceId == workspaceId, cancellationToken);
        if (command is null) return null;
        var mapped = await MapResponsesAsync([command], actor, cancellationToken);
        return mapped[0];
    }

    public async Task<RemoteCommandResponse?> RequestAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid deviceId,
        CreateRemoteCommandRequest request,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        if (!environment.IsDevelopment())
        {
            throw new InvalidOperationException("A live command provider is not configured in this environment.");
        }

        var device = await dataContext.DeviceMasterRecords.SingleOrDefaultAsync(item =>
            item.Id == deviceId && item.TenantId == tenantId && item.WorkspaceId == workspaceId,
            cancellationToken);
        if (device is null) return null;

        var commandName = request.Command.Trim().ToUpperInvariant();
        if (!providerAdapter.Supports(device, commandName))
        {
            throw new ArgumentException("This provider and enrollment do not support that command.");
        }
        if (string.IsNullOrWhiteSpace(request.Reason))
        {
            throw new ArgumentException("Enter a reason for this command.");
        }
        if (commandName is "RETIRE" or "WIPE"
            && !string.Equals(
                request.DeviceNameConfirmation.Trim(),
                device.DeviceName,
                StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Type the device name to confirm this command.");
        }

        var now = DateTimeOffset.UtcNow;
        var correlationId = Guid.NewGuid();
        var portalSettings = await settingsService.GetRecordAsync(tenantId, workspaceId, cancellationToken);
        var requiresSecondApproval = commandName == "WIPE" && portalSettings.RequireSecondApprovalForWipe;
        var record = new RemoteCommandRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            DeviceId = device.Id,
            ProviderId = GetProviderId(device.MdmProvider),
            Command = commandName,
            Reason = request.Reason.Trim(),
            Status = "Requested",
            ProviderOperationId = "",
            FailureReason = "",
            CorrelationId = correlationId,
            RequestedByUserId = GetActorId(actor),
            RequestedBy = GetActorName(actor),
            RequestedAt = now,
            UpdatedAt = now,
            RequiresSecondApproval = requiresSecondApproval,
            SecondApprovalStatus = requiresSecondApproval ? "Pending" : "Not required",
            SecondApprovedByUserId = Guid.Empty,
            SecondApprovedBy = ""
        };
        dataContext.RemoteCommandRecords.Add(record);
        AddAudit(record, actor, "Remote command requested", "Success", record.Reason, now);
        if (!requiresSecondApproval)
        {
            await DispatchAsync(record, device, actor, now, cancellationToken);
        }
        await dataContext.SaveChangesAsync(cancellationToken);
        if (!requiresSecondApproval) queue.Enqueue(record.Id);
        return await GetAsync(tenantId, workspaceId, record.Id, actor, cancellationToken);
    }

    public async Task<RemoteCommandResponse?> ApproveAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid commandId,
        ApproveRemoteCommandRequest request,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var record = await dataContext.RemoteCommandRecords.SingleOrDefaultAsync(item =>
            item.Id == commandId && item.TenantId == tenantId && item.WorkspaceId == workspaceId,
            cancellationToken);
        if (record is null) return null;
        if (!record.RequiresSecondApproval || record.SecondApprovalStatus != "Pending")
        {
            throw new InvalidOperationException("This command is not waiting for a second approval.");
        }
        if (record.RequestedByUserId == GetActorId(actor))
        {
            throw new InvalidOperationException("A different administrator must approve this command.");
        }
        if (string.IsNullOrWhiteSpace(request.Reason))
        {
            throw new ArgumentException("Enter a reason for this approval.");
        }

        var device = await dataContext.DeviceMasterRecords.SingleOrDefaultAsync(item =>
            item.Id == record.DeviceId && item.TenantId == tenantId && item.WorkspaceId == workspaceId,
            cancellationToken);
        if (device is null) return null;

        var now = DateTimeOffset.UtcNow;
        var approvedRecord = record with
        {
            SecondApprovalStatus = "Approved",
            SecondApprovedByUserId = GetActorId(actor),
            SecondApprovedBy = GetActorName(actor),
            UpdatedAt = now
        };
        dataContext.Entry(record).CurrentValues.SetValues(approvedRecord);
        AddAudit(approvedRecord, actor, "Remote command second approval", "Success", request.Reason.Trim(), now);
        await DispatchAsync(approvedRecord, device, actor, now, cancellationToken);
        await dataContext.SaveChangesAsync(cancellationToken);
        queue.Enqueue(record.Id);
        return await GetAsync(tenantId, workspaceId, commandId, actor, cancellationToken);
    }

    public async Task ProcessAsync(Guid commandId, CancellationToken cancellationToken)
    {
        await SetAcknowledgedAsync(commandId, cancellationToken);
        await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken);

        var record = await dataContext.RemoteCommandRecords.SingleOrDefaultAsync(
            item => item.Id == commandId, cancellationToken);
        if (record is null || record.Status != "Acknowledged") return;
        var device = await dataContext.DeviceMasterRecords.SingleOrDefaultAsync(
            item => item.Id == record.DeviceId
                && item.TenantId == record.TenantId
                && item.WorkspaceId == record.WorkspaceId, cancellationToken);
        if (device is null)
        {
            await FailAsync(commandId, "The device is no longer available in this workspace.", cancellationToken);
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var shouldFail = device.DisplayId == "DV-20489";
        var updatedRecord = record with
        {
            Status = shouldFail ? "Failed" : "Completed",
            FailureReason = shouldFail ? "The test device did not respond to the provider." : "",
            UpdatedAt = now
        };
        dataContext.Entry(record).CurrentValues.SetValues(updatedRecord);
        if (!shouldFail)
        {
            ApplyCompletedCommand(device, record.Command, now);
        }
        AddAudit(
            updatedRecord,
            GetSystemActor(),
            shouldFail ? "Remote command failed" : "Remote command completed",
            shouldFail ? "Failure" : "Success",
            shouldFail ? updatedRecord.FailureReason : "The provider completed the command.",
            now);
        await dataContext.SaveChangesAsync(cancellationToken);
    }

    public async Task FailAsync(Guid commandId, string reason, CancellationToken cancellationToken)
    {
        var record = await dataContext.RemoteCommandRecords.SingleOrDefaultAsync(
            item => item.Id == commandId, cancellationToken);
        if (record is null || record.Status is "Completed" or "Failed") return;

        var now = DateTimeOffset.UtcNow;
        var updated = record with { Status = "Failed", FailureReason = reason, UpdatedAt = now };
        dataContext.Entry(record).CurrentValues.SetValues(updated);
        AddAudit(updated, GetSystemActor(), "Remote command failed", "Failure", reason, now);
        await dataContext.SaveChangesAsync(cancellationToken);
    }

    private async Task DispatchAsync(
        RemoteCommandRecord record,
        DeviceMasterRecord device,
        ClaimsPrincipal actor,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var operationId = await providerAdapter.SendAsync(device, record.Command, cancellationToken);
        var sent = record with
        {
            Status = "Sent to provider",
            ProviderOperationId = operationId,
            UpdatedAt = now
        };
        await SaveRecordUpdateAsync(record, sent, cancellationToken);
        AddAudit(sent, actor, "Remote command sent to provider", "Success", $"Provider operation: {operationId}.", now);
    }

    private async Task SaveRecordUpdateAsync(
        RemoteCommandRecord current,
        RemoteCommandRecord updated,
        CancellationToken cancellationToken)
    {
        var entry = dataContext.Entry(current);
        if (entry.State != EntityState.Detached)
        {
            entry.CurrentValues.SetValues(updated);
            return;
        }

        var tracked = await dataContext.RemoteCommandRecords.SingleOrDefaultAsync(
            item => item.Id == current.Id, cancellationToken);
        if (tracked is null)
        {
            dataContext.RemoteCommandRecords.Add(updated);
            return;
        }
        dataContext.Entry(tracked).CurrentValues.SetValues(updated);
    }

    private async Task SetAcknowledgedAsync(Guid commandId, CancellationToken cancellationToken)
    {
        var record = await dataContext.RemoteCommandRecords.SingleOrDefaultAsync(
            item => item.Id == commandId, cancellationToken);
        if (record is null || record.Status != "Sent to provider") return;
        var now = DateTimeOffset.UtcNow;
        var updated = record with { Status = "Acknowledged", UpdatedAt = now };
        dataContext.Entry(record).CurrentValues.SetValues(updated);
        AddAudit(updated, GetSystemActor(), "Remote command acknowledged", "Success", "The provider accepted the command.", now);
        await dataContext.SaveChangesAsync(cancellationToken);
    }

    private void ApplyCompletedCommand(DeviceMasterRecord device, string command, DateTimeOffset now)
    {
        switch (command)
        {
            case "LOCK":
                dataContext.Entry(device).Property(item => item.LifecycleState).CurrentValue =
                    DeviceLifecycleState.Suspended;
                break;
            case "RETIRE":
                dataContext.Entry(device).Property(item => item.LifecycleState).CurrentValue =
                    DeviceLifecycleState.Retired;
                break;
            case "WIPE":
                dataContext.Entry(device).Property(item => item.LifecycleState).CurrentValue =
                    DeviceLifecycleState.WipeIssued;
                break;
            case "SYNC":
                dataContext.Entry(device).Reference(item => item.LastUsedSignals).CurrentValue =
                    device.LastUsedSignals with
                    {
                        LastMdmCloudSyncAt = now,
                        LastMdmCloudSyncSource = device.MdmProvider
                    };
                break;
        }
        dataContext.Entry(device).Property(item => item.UpdatedAt).CurrentValue = now;
    }

    private async Task<IReadOnlyList<RemoteCommandResponse>> MapResponsesAsync(
        IReadOnlyList<RemoteCommandRecord> records,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        if (records.Count == 0) return [];
        var ids = records.Select(item => item.DeviceId).Distinct().ToArray();
        var devices = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(item => ids.Contains(item.Id))
            .ToDictionaryAsync(item => item.Id, cancellationToken);
        var actorId = GetActorId(actor);
        return records.Select(record =>
        {
            devices.TryGetValue(record.DeviceId, out var device);
            return new RemoteCommandResponse(
                record.Id,
                record.DeviceId,
                device?.DisplayId ?? "Unknown device",
                device?.DeviceName ?? "Device no longer available",
                device?.OwnerDisplayName ?? "",
                record.ProviderId,
                record.Command,
                record.Reason,
                record.Status,
                record.ProviderOperationId,
                record.FailureReason,
                record.CorrelationId,
                record.RequestedBy,
                record.RequestedAt,
                record.UpdatedAt,
                record.RequiresSecondApproval,
                record.SecondApprovalStatus,
                record.SecondApprovedBy,
                record.RequiresSecondApproval
                    && record.SecondApprovalStatus == "Pending"
                    && actorId != record.RequestedByUserId
                    && actor.Identity?.IsAuthenticated == true);
        }).ToArray();
    }

    private void AddAudit(
        RemoteCommandRecord record,
        ClaimsPrincipal actor,
        string action,
        string outcome,
        string reason,
        DateTimeOffset occurredAt)
    {
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = record.TenantId,
            WorkspaceId = record.WorkspaceId,
            CorrelationId = record.CorrelationId,
            OccurredAt = occurredAt,
            ActorUserId = GetActorId(actor),
            ActorDisplayName = GetActorName(actor),
            ActorRole = actor.Identity?.IsAuthenticated == true
                ? actor.FindFirstValue(ClaimTypes.Role) ?? "Administrator"
                : "Development operator",
            Action = action,
            TargetType = "Device command",
            TargetId = record.DeviceId,
            TargetDisplayName = record.DeviceId.ToString(),
            Outcome = outcome,
            Reason = reason
        });
    }

    private async Task<IReadOnlyList<RemoteCommandResponse>> MapResponsesAsync(
        IReadOnlyList<RemoteCommandRecord> records,
        CancellationToken cancellationToken) =>
        await MapResponsesAsync(records, GetSystemActor(), cancellationToken);

    private static string GetProviderId(string provider) => provider switch
    {
        "Intune" => "intune",
        "Apple MDM" => "apple",
        "Android Enterprise" => "android",
        _ => throw new ArgumentException("The device has an unsupported management provider.")
    };

    private static Guid GetActorId(ClaimsPrincipal actor) =>
        Guid.TryParse(actor.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : DevelopmentActorId;

    private static string GetActorName(ClaimsPrincipal actor) =>
        actor.Identity?.IsAuthenticated == true
            ? actor.Identity.Name ?? actor.FindFirstValue(ClaimTypes.Email) ?? "Administrator"
            : "Development operator";

    private static ClaimsPrincipal GetSystemActor() =>
        new(new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, DevelopmentActorId.ToString()),
            new Claim(ClaimTypes.Name, "MDM provider simulator"),
            new Claim(ClaimTypes.Role, "Service Integration")
        }, "RemoteCommandProcessor"));
}
