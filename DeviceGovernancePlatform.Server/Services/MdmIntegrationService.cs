using System.Security.Claims;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class MdmIntegrationService(
    DataContext dataContext,
    IMdmProviderAdapter providerAdapter,
    IDataProtectionProvider dataProtectionProvider,
    MdmIntegrationPermissionService permissionService,
    IHostEnvironment environment) : IMdmIntegrationService
{
    private static readonly MdmProviderDefinition[] ProviderDefinitions =
    [
        new("intune", "Microsoft Intune", "inventory", "compliance", "lock", "wipe"),
        new("apple", "Apple MDM", "inventory", "compliance", "lock", "wipe"),
        new("android", "Android Enterprise", "inventory", "compliance", "lock", "wipe")
    ];

    private static readonly int[] AllowedScheduleIntervals = [15, 30, 60, 1440];

    public async Task<MdmIntegrationsResponse> GetOverviewAsync(
        Guid tenantId,
        Guid workspaceId,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var settings = await EnsureSettingsAsync(tenantId, workspaceId, cancellationToken);
        var history = await dataContext.MdmSyncHistoryRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var devices = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;
        var lastSuccessfulSyncAt = history
            .Where(item => item.Outcome == "Completed")
            .Select(item => (DateTimeOffset?)item.OccurredAt)
            .Max()
            ?? devices
                .Select(device => device.LastUsedSignals.LastMdmCloudSyncAt)
                .Where(timestamp => timestamp.HasValue)
                .Select(timestamp => timestamp!.Value)
                .OrderByDescending(timestamp => timestamp)
                .Select(timestamp => (DateTimeOffset?)timestamp)
                .FirstOrDefault();
        var staleDeviceCount = devices.Count(device =>
            device.LastUsedSignals.LastMdmCloudSyncAt is not { } lastSync
            || now - lastSync > TimeSpan.FromMinutes(60));

        var providers = ProviderDefinitions.Select(definition =>
        {
            var providerSettings = settings.Single(item => item.ProviderId == definition.Id);
            var latestSync = history
                .Where(item => item.ProviderId == definition.Id)
                .OrderByDescending(item => item.OccurredAt)
                .FirstOrDefault();
            var status = latestSync?.Outcome == "Failed"
                ? "Needs attention"
                : providerSettings.IsConnected && providerSettings.ConsentGranted
                    ? "Connected"
                    : "Not connected";
            return ToProviderResponse(definition, providerSettings, status, environment.IsDevelopment());
        }).ToArray();

        return new MdmIntegrationsResponse(
            providers,
            permissionService.CanManageOrUseDevelopmentSimulator(actor),
            staleDeviceCount,
            history.Count(item => item.Outcome == "Failed"),
            0,
            lastSuccessfulSyncAt,
            lastSuccessfulSyncAt is { } syncAt && now - syncAt <= TimeSpan.FromMinutes(60));
    }

    private void ApplySettingsUpdate(
        MdmIntegrationSettings current,
        MdmIntegrationSettings updated) =>
        dataContext.Entry(current).CurrentValues.SetValues(updated);

    public async Task<IReadOnlyList<MdmSyncHistoryResponse>> GetHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        string? outcome,
        CancellationToken cancellationToken)
    {
        var query = dataContext.MdmSyncHistoryRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId);
        if (!string.IsNullOrWhiteSpace(outcome) && outcome != "All")
        {
            query = query.Where(item => item.Outcome == outcome);
        }

        var history = await query
            .OrderByDescending(item => item.OccurredAt)
            .Take(100)
            .ToListAsync(cancellationToken);
        return history.Select(ToHistoryResponse).ToArray();
    }

    public async Task<MdmProviderResponse?> ConnectAsync(
        string providerId,
        Guid tenantId,
        Guid workspaceId,
        MdmConnectRequest request,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var definition = FindProvider(providerId);
        if (definition is null) return null;
        if (string.IsNullOrWhiteSpace(request.TenantIdentifier)
            || string.IsNullOrWhiteSpace(request.ClientId)
            || !request.ConsentGranted)
        {
            throw new ArgumentException("Enter the tenant ID, client ID, and confirm consent before connecting.");
        }

        var settings = (await EnsureSettingsAsync(tenantId, workspaceId, cancellationToken))
            .Single(item => item.ProviderId == definition.Id);
        var now = DateTimeOffset.UtcNow;
        var encryptedSecret = string.IsNullOrWhiteSpace(request.ClientSecret)
            ? settings.EncryptedClientSecret
            : dataProtectionProvider.CreateProtector("DeviceGovernance.MdmProviderSecret.v1")
                .Protect(request.ClientSecret);
        var updated = settings with
        {
            IsConnected = true,
            ConsentGranted = true,
            TenantIdentifier = request.TenantIdentifier.Trim(),
            ClientId = request.ClientId.Trim(),
            EncryptedClientSecret = encryptedSecret,
            UpdatedAt = now
        };
        ApplySettingsUpdate(settings, updated);
        AddAudit(
            tenantId, workspaceId, actor, now, Guid.NewGuid(),
            "MDM provider connected", definition.Name,
            "Provider settings and consent were saved. The secret is write-only.");
        await dataContext.SaveChangesAsync(cancellationToken);
        return ToProviderResponse(definition, updated, "Connected", environment.IsDevelopment());
    }

    public async Task<MdmProviderResponse?> UpdateScheduleAsync(
        string providerId,
        Guid tenantId,
        Guid workspaceId,
        int scheduleMinutes,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var definition = FindProvider(providerId);
        if (definition is null) return null;
        if (!AllowedScheduleIntervals.Contains(scheduleMinutes))
        {
            throw new ArgumentException("Choose 15 minutes, 30 minutes, 1 hour, or daily.");
        }

        var settings = (await EnsureSettingsAsync(tenantId, workspaceId, cancellationToken))
            .Single(item => item.ProviderId == definition.Id);
        var now = DateTimeOffset.UtcNow;
        var updated = settings with { ScheduleMinutes = scheduleMinutes, UpdatedAt = now };
        ApplySettingsUpdate(settings, updated);
        AddAudit(
            tenantId, workspaceId, actor, now, Guid.NewGuid(),
            "MDM sync schedule changed", definition.Name,
            $"Sync schedule changed to {FormatSchedule(scheduleMinutes)}.");
        await dataContext.SaveChangesAsync(cancellationToken);
        var status = updated.IsConnected && updated.ConsentGranted ? "Connected" : "Not connected";
        return ToProviderResponse(definition, updated, status, environment.IsDevelopment());
    }

    public async Task<MdmSyncHistoryResponse?> SyncAsync(
        string providerId,
        Guid tenantId,
        Guid workspaceId,
        bool simulateFailure,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken)
    {
        var definition = FindProvider(providerId);
        if (definition is null) return null;
        var settings = (await EnsureSettingsAsync(tenantId, workspaceId, cancellationToken))
            .Single(item => item.ProviderId == definition.Id);
        if (!settings.IsConnected || !settings.ConsentGranted)
        {
            throw new InvalidOperationException("Connect this provider and confirm consent before syncing.");
        }
        if (!environment.IsDevelopment())
        {
            throw new InvalidOperationException("A live provider connection is not configured in this environment.");
        }
        var providerName = definition.Id switch
        {
            "intune" => "Intune",
            "apple" => "Apple MDM",
            "android" => "Android Enterprise",
            _ => throw new InvalidOperationException("Unknown MDM provider.")
        };
        var devices = await dataContext.DeviceMasterRecords
            .Where(device => device.TenantId == tenantId
                && device.WorkspaceId == workspaceId
                && device.MdmProvider == providerName)
            .ToListAsync(cancellationToken);
        var syncDevices = devices.Select(device =>
            new MdmSyncDevice(device.Id, device.DisplayId, device.DeviceName, device.OwnerEmail)).ToArray();
        var correlationId = Guid.NewGuid();
        var requestedAt = DateTimeOffset.UtcNow;
        var result = await providerAdapter.SyncAsync(
            definition.Id, syncDevices, simulateFailure, cancellationToken);
        var completedAt = DateTimeOffset.UtcNow;
        var actorName = GetActorName(actor);
        var history = new MdmSyncHistoryRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            ProviderId = definition.Id,
            CorrelationId = correlationId,
            OccurredAt = completedAt,
            ActorUserId = GetActorId(actor),
            ActorDisplayName = actorName,
            Outcome = result.Succeeded ? "Completed" : "Failed",
            DevicesUpdated = result.Succeeded ? result.DeviceIds.Count : 0,
            ErrorMessage = result.ErrorMessage
        };
        dataContext.MdmSyncHistoryRecords.Add(history);
        AddAudit(
            tenantId, workspaceId, actor, requestedAt, correlationId,
            "MDM sync requested", definition.Name, $"A sync was requested for {definition.Name}.");

        foreach (var device in devices.Where(item => result.DeviceIds.Contains(item.Id)))
        {
            dataContext.Entry(device).Reference(item => item.LastUsedSignals).CurrentValue =
                device.LastUsedSignals with
                {
                    LastMdmCloudSyncAt = completedAt,
                    LastMdmCloudSyncSource = definition.Name
                };
            dataContext.Entry(device).Property(item => item.ComplianceEvaluatedAt).CurrentValue = completedAt;
            dataContext.Entry(device).Property(item => item.UpdatedAt).CurrentValue = completedAt;
        }

        var updatedSettings = settings with
        {
            LastSyncAt = completedAt,
            LastSyncResult = history.Outcome,
            LastDevicesSynced = history.DevicesUpdated,
            LastSyncError = history.ErrorMessage,
            UpdatedAt = completedAt
        };
        ApplySettingsUpdate(settings, updatedSettings);
        AddAudit(
            tenantId, workspaceId, actor, completedAt, correlationId,
            result.Succeeded ? "MDM sync completed" : "MDM sync failed",
            definition.Name,
            result.Succeeded
                ? $"Updated {history.DevicesUpdated} device(s)."
                : result.ErrorMessage,
            result.Succeeded ? "Success" : "Failure");
        await dataContext.SaveChangesAsync(cancellationToken);
        return ToHistoryResponse(history);
    }

    private async Task<List<MdmIntegrationSettings>> EnsureSettingsAsync(
        Guid tenantId,
        Guid workspaceId,
        CancellationToken cancellationToken)
    {
        var settings = await dataContext.MdmIntegrationSettings
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;
        foreach (var definition in ProviderDefinitions)
        {
            if (settings.Any(item => item.ProviderId == definition.Id)) continue;
            var initial = new MdmIntegrationSettings
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                WorkspaceId = workspaceId,
                ProviderId = definition.Id,
                IsConnected = environment.IsDevelopment(),
                ConsentGranted = environment.IsDevelopment(),
                TenantIdentifier = "",
                ClientId = "",
                EncryptedClientSecret = "",
                ScheduleMinutes = 60,
                LastSyncAt = null,
                LastSyncResult = "",
                LastDevicesSynced = 0,
                LastSyncError = "",
                CreatedAt = now,
                UpdatedAt = now
            };
            dataContext.MdmIntegrationSettings.Add(initial);
            settings.Add(initial);
        }

        if (dataContext.ChangeTracker.HasChanges())
        {
            await dataContext.SaveChangesAsync(cancellationToken);
        }
        return settings;
    }

    private void AddAudit(
        Guid tenantId,
        Guid workspaceId,
        ClaimsPrincipal actor,
        DateTimeOffset occurredAt,
        Guid correlationId,
        string action,
        string providerName,
        string reason,
        string outcome = "Success")
    {
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = correlationId,
            OccurredAt = occurredAt,
            ActorUserId = GetActorId(actor),
            ActorDisplayName = GetActorName(actor),
            ActorRole = actor.Identity?.IsAuthenticated == true
                ? "Integration administrator"
                : "Development operator (unverified)",
            Action = action,
            TargetType = "MDM provider",
            TargetId = Guid.Empty,
            TargetDisplayName = providerName,
            Outcome = outcome,
            Reason = reason
        });
    }

    private static MdmProviderResponse ToProviderResponse(
        MdmProviderDefinition definition,
        MdmIntegrationSettings settings,
        string status,
        bool usesSimulator) =>
        new(
            definition.Id,
            definition.Name,
            status,
            settings.LastSyncAt,
            settings.LastSyncAt?.AddMinutes(settings.ScheduleMinutes),
            settings.LastDevicesSynced,
            definition.Capabilities,
            settings.ScheduleMinutes,
            usesSimulator,
            settings.TenantIdentifier,
            settings.ClientId,
            settings.ConsentGranted);

    private static MdmSyncHistoryResponse ToHistoryResponse(MdmSyncHistoryRecord history)
    {
        var definition = FindProvider(history.ProviderId)!;
        return new MdmSyncHistoryResponse(
            history.Id,
            history.ProviderId,
            definition.Name,
            history.CorrelationId,
            history.OccurredAt,
            history.ActorDisplayName,
            history.Outcome,
            history.DevicesUpdated,
            history.ErrorMessage);
    }

    private static MdmProviderDefinition? FindProvider(string providerId) =>
        ProviderDefinitions.SingleOrDefault(item =>
            item.Id.Equals(providerId, StringComparison.OrdinalIgnoreCase));

    private static Guid GetActorId(ClaimsPrincipal actor) =>
        Guid.TryParse(actor.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : Guid.Empty;

    private static string GetActorName(ClaimsPrincipal actor) =>
        actor.Identity?.IsAuthenticated == true
            ? actor.Identity.Name ?? actor.FindFirstValue(ClaimTypes.Email) ?? "Integration administrator"
            : "Development operator";

    private static string FormatSchedule(int minutes) =>
        minutes == 1440 ? "daily" : minutes == 60 ? "every hour" : $"every {minutes} minutes";

    private sealed record MdmProviderDefinition(
        string Id,
        string Name,
        params string[] CapabilityNames)
    {
        public IReadOnlyList<string> Capabilities => CapabilityNames
            .Select(name => name switch
            {
                "inventory" => "device list",
                "compliance" => "security status",
                "lock" => "lock",
                "wipe" => "wipe",
                _ => name
            })
            .ToArray();
    }
}
