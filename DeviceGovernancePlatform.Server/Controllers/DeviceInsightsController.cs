using System.Security.Claims;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin")]
public sealed class DeviceInsightsController(DataContext dataContext) : ControllerBase
{
    [HttpGet("devices/{id:guid}/last-used")]
    [ProducesResponseType<IReadOnlyList<DeviceSignalResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<DeviceSignalResponse>>> GetLastUsed(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var device = await GetDeviceAsync(id, tenantId, workspaceId, cancellationToken);
        if (device is null) return NotFound();
        var signals = device.LastUsedSignals;
        var responses = new[]
        {
            Signal("Last MDM sync", signals.LastMdmCloudSyncAt, signals.LastMdmCloudSyncSource, tenantId, workspaceId),
            Signal("Device check-in", signals.LastHardwareDeviceCheckInAt, signals.LastHardwareDeviceCheckInSource, tenantId, workspaceId),
            Signal("PWA login", signals.LastPwaAuthenticationAt, signals.LastPwaAuthenticationSource, tenantId, workspaceId),
            Signal("PWA activity", signals.LastPwaForegroundActivityAt, signals.LastPwaForegroundActivitySource, tenantId, workspaceId),
            Signal("API request", signals.LastProtectedApiRequestAt, signals.LastProtectedApiRequestSource, tenantId, workspaceId),
            Signal("Session", signals.LastSessionStartAt, signals.LastSessionStartSource, tenantId, workspaceId),
            Signal("Logout", signals.LastExplicitLogoutAt, signals.LastExplicitLogoutSource, tenantId, workspaceId)
        };
        return Ok(responses);
    }

    [HttpGet("devices/{id:guid}/usage")]
    [ProducesResponseType<IReadOnlyList<DeviceUsageResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<DeviceUsageResponse>>> GetUsage(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var device = await GetDeviceAsync(id, tenantId, workspaceId, cancellationToken);
        if (device is null) return NotFound();
        var signals = device.LastUsedSignals;
        return Ok(new[]
        {
            Usage("PWA login", signals.LastPwaAuthenticationAt, signals.LastPwaAuthenticationSource, tenantId, workspaceId),
            Usage("PWA activity", signals.LastPwaForegroundActivityAt, signals.LastPwaForegroundActivitySource, tenantId, workspaceId),
            Usage("Protected API request", signals.LastProtectedApiRequestAt, signals.LastProtectedApiRequestSource, tenantId, workspaceId),
            Usage("Session start", signals.LastSessionStartAt, signals.LastSessionStartSource, tenantId, workspaceId)
        });
    }

    [HttpGet("devices/{id:guid}/identifiers")]
    [ProducesResponseType<DeviceIdentifiersResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> GetIdentifiers(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        [FromQuery] bool reveal,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var device = await GetDeviceAsync(id, tenantId, workspaceId, cancellationToken);
        if (device is null) return NotFound();

        if (reveal)
        {
            var permitted = User.IsInRole("SystemAdmin");
            var actor = GetActor();
            dataContext.AuditRecords.Add(new AuditRecord
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                WorkspaceId = workspaceId,
                CorrelationId = Guid.NewGuid(),
                OccurredAt = DateTimeOffset.UtcNow,
                ActorUserId = actor.UserId,
                ActorDisplayName = actor.Name,
                ActorRole = actor.Role,
                Action = "DEVICE_IDENTIFIER_REVEAL_ATTEMPT",
                TargetType = "Device",
                TargetId = device.Id,
                TargetDisplayName = $"{device.DisplayId} · {device.DeviceName}",
                Outcome = permitted ? "Review" : "Denied",
                Reason = permitted
                    ? "A privileged identifier reveal was requested; unmasked identifiers are not stored in this source record."
                    : "An identifier reveal was denied because the actor lacks SystemAdmin permission."
            });
            await dataContext.SaveChangesAsync(cancellationToken);
            if (!permitted) return Forbid();
            return Conflict(new { message = "Unmasked identifiers are not available from the connected MDM record." });
        }

        return Ok(new DeviceIdentifiersResponse(
            device.Id,
            device.DisplayId,
            device.MaskedSerialNumber,
            null,
            null,
            device.MdmProvider,
            tenantId,
            workspaceId));
    }

    [HttpGet("devices/{id:guid}/network-history")]
    [ProducesResponseType<IReadOnlyList<DeviceNetworkObservationResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<DeviceNetworkObservationResponse>>> GetNetworkHistory(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var device = await GetDeviceAsync(id, tenantId, workspaceId, cancellationToken);
        if (device is null) return NotFound();
        var observedAt = device.LastUsedSignals.LastHardwareDeviceCheckInAt
            ?? device.LastUsedSignals.LastMdmCloudSyncAt;
        if (string.IsNullOrWhiteSpace(device.LastObservedIp) && observedAt is null)
        {
            return Ok(Array.Empty<DeviceNetworkObservationResponse>());
        }

        return Ok(new[]
        {
            new DeviceNetworkObservationResponse(
                observedAt,
                device.MaskedLastObservedIp,
                device.MdmProvider,
                Freshness(observedAt),
                tenantId,
                workspaceId)
        });
    }

    [HttpGet("devices/{id:guid}/sessions")]
    [ProducesResponseType<IReadOnlyList<DeviceSessionResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<DeviceSessionResponse>>> GetSessions(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var device = await GetDeviceAsync(id, tenantId, workspaceId, cancellationToken);
        if (device is null) return NotFound();
        var signals = device.LastUsedSignals;
        return Ok(new[]
        {
            new DeviceSessionResponse(
                "Session started",
                signals.LastSessionStartAt,
                signals.LastSessionStartSource,
                Freshness(signals.LastSessionStartAt),
                tenantId,
                workspaceId),
            new DeviceSessionResponse(
                "Explicit logout",
                signals.LastExplicitLogoutAt,
                signals.LastExplicitLogoutSource,
                Freshness(signals.LastExplicitLogoutAt),
                tenantId,
                workspaceId)
        });
    }

    [HttpGet("devices/{id:guid}/audit")]
    [ProducesResponseType<IReadOnlyList<DeviceAuditResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<DeviceAuditResponse>>> GetDeviceAudit(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var exists = await dataContext.DeviceMasterRecords.AsNoTracking().AnyAsync(device =>
            device.Id == id && device.TenantId == tenantId && device.WorkspaceId == workspaceId,
            cancellationToken);
        if (!exists) return NotFound();
        var records = await dataContext.AuditRecords.AsNoTracking()
            .Where(record => record.TenantId == tenantId
                && record.WorkspaceId == workspaceId
                && record.TargetId == id)
            .OrderByDescending(record => record.OccurredAt)
            .Select(record => new DeviceAuditResponse(
                record.Id,
                record.CorrelationId,
                record.OccurredAt,
                record.ActorDisplayName,
                record.ActorRole,
                record.Action,
                record.Outcome,
                record.Reason,
                record.TenantId,
                record.WorkspaceId))
            .ToListAsync(cancellationToken);
        return Ok(records);
    }

    [HttpGet("tracking/dashboard")]
    [ProducesResponseType<TrackingDashboardResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<TrackingDashboardResponse>> GetTrackingDashboard(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var policy = await GetPolicyAsync(tenantId, workspaceId, cancellationToken);
        if (policy is null) return NotFound();
        var devices = await dataContext.DeviceMasterRecords.AsNoTracking()
            .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var classifications = devices.Select(device => Classify(device, policy, DateTimeOffset.UtcNow)).ToArray();
        return Ok(new TrackingDashboardResponse(
            tenantId,
            workspaceId,
            devices.Count,
            devices.Count(device => device.ApprovalState == DeviceApprovalState.Pending),
            devices.Count(device => device.ApprovalState == DeviceApprovalState.Approved),
            devices.Count(device => device.ComplianceState == DeviceComplianceState.NonCompliant),
            devices.Count(device => device.LifecycleState == DeviceLifecycleState.Suspended
                || device.ApprovalState == DeviceApprovalState.Suspended),
            devices.Count(device => device.ApprovalState == DeviceApprovalState.Revoked),
            devices.Count(device => device.LifecycleState == DeviceLifecycleState.Retired),
            classifications.Count(value => value == "Active today"),
            classifications.Count(value => value == "Recently active"),
            classifications.Count(value => value == "Inactive"),
            classifications.Count(value => value == "Dormant"),
            classifications.Count(value => value == "Never used"),
            classifications.Count(value => value == "Unknown"),
            DateTimeOffset.UtcNow));
    }

    [HttpGet("tracking/inactive-devices")]
    [ProducesResponseType<IReadOnlyList<InactiveDeviceResponse>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<InactiveDeviceResponse>>> GetInactiveDevices(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var policy = await GetPolicyAsync(tenantId, workspaceId, cancellationToken);
        if (policy is null) return NotFound();
        var devices = await dataContext.DeviceMasterRecords.AsNoTracking()
            .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;
        var inactive = devices.Select(device =>
            {
                var latest = LatestActivity(device);
                var classification = Classify(device, policy, now);
                return new { Device = device, Latest = latest, Classification = classification };
            })
            .Where(item => item.Classification is "Inactive" or "Dormant" or "Never used" or "Unknown")
            .OrderBy(item => item.Latest ?? DateTimeOffset.MinValue)
            .Select(item => new InactiveDeviceResponse(
                item.Device.Id,
                item.Device.DisplayId,
                item.Device.DeviceName,
                item.Device.OwnerDisplayName,
                item.Device.ApprovalState.ToString(),
                item.Device.ComplianceState.ToString(),
                item.Latest,
                item.Classification,
                tenantId,
                workspaceId))
            .ToArray();
        return Ok(inactive);
    }

    [HttpGet("tracking/policies")]
    [ProducesResponseType<TrackingPolicyResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<TrackingPolicyResponse>> GetTrackingPolicy(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var policy = await GetPolicyAsync(tenantId, workspaceId, cancellationToken);
        return policy is null ? NotFound() : Ok(Map(policy));
    }

    [HttpPost("tracking/policies")]
    [ProducesResponseType<TrackingPolicyResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<TrackingPolicyResponse>> UpdateTrackingPolicy(
        [FromBody] UpdateTrackingPolicyRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length < 12)
        {
            return BadRequest(new { message = "A reason with at least 12 non-whitespace characters is required." });
        }
        if (request.DormantAfterDays <= request.InactiveAfterDays
            || request.RetentionDays <= request.DormantAfterDays)
        {
            return BadRequest(new { message = "Dormant and retention limits must be greater than their preceding thresholds." });
        }

        var policy = await GetPolicyAsync(tenantId, workspaceId, cancellationToken);
        if (policy is null) return NotFound();
        policy.ActiveWithinHours = request.ActiveWithinHours;
        policy.InactiveAfterDays = request.InactiveAfterDays;
        policy.DormantAfterDays = request.DormantAfterDays;
        policy.RetentionDays = request.RetentionDays;
        policy.UpdatedAt = DateTimeOffset.UtcNow;

        var actor = GetActor();
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = Guid.NewGuid(),
            OccurredAt = policy.UpdatedAt,
            ActorUserId = actor.UserId,
            ActorDisplayName = actor.Name,
            ActorRole = actor.Role,
            Action = "TRACKING_POLICY_UPDATED",
            TargetType = "TrackingPolicy",
            TargetId = policy.Id,
            TargetDisplayName = "Device tracking policy",
            Outcome = "Success",
            Reason = request.Reason.Trim()
        });
        await dataContext.SaveChangesAsync(cancellationToken);
        return Ok(Map(policy));
    }

    private Task<DeviceMasterRecord?> GetDeviceAsync(
        Guid id,
        Guid tenantId,
        Guid workspaceId,
        CancellationToken cancellationToken) =>
        dataContext.DeviceMasterRecords.AsNoTracking().SingleOrDefaultAsync(device =>
            device.Id == id && device.TenantId == tenantId && device.WorkspaceId == workspaceId,
            cancellationToken);

    private Task<TrackingPolicyRecord?> GetPolicyAsync(
        Guid tenantId,
        Guid workspaceId,
        CancellationToken cancellationToken) =>
        dataContext.TrackingPolicies.SingleOrDefaultAsync(policy =>
            policy.TenantId == tenantId && policy.WorkspaceId == workspaceId,
            cancellationToken);

    private static DeviceSignalResponse Signal(
        string name,
        DateTimeOffset? occurredAt,
        string source,
        Guid tenantId,
        Guid workspaceId) =>
        new(name, occurredAt, source, Freshness(occurredAt), tenantId, workspaceId);

    private static DeviceUsageResponse Usage(
        string signal,
        DateTimeOffset? occurredAt,
        string source,
        Guid tenantId,
        Guid workspaceId) =>
        new(signal, occurredAt, source, Freshness(occurredAt), tenantId, workspaceId);

    private static string Freshness(DateTimeOffset? timestamp)
    {
        if (timestamp is null) return "Unknown";
        var age = DateTimeOffset.UtcNow - timestamp.Value;
        if (age < TimeSpan.Zero) return "Clock skew";
        if (age <= TimeSpan.FromHours(1)) return "Fresh";
        if (age <= TimeSpan.FromHours(24)) return "Recent";
        return "Stale";
    }

    private static DateTimeOffset? LatestActivity(DeviceMasterRecord device) =>
        new[]
        {
            device.LastUsedSignals.LastPwaAuthenticationAt,
            device.LastUsedSignals.LastPwaForegroundActivityAt,
            device.LastUsedSignals.LastProtectedApiRequestAt,
            device.LastUsedSignals.LastSessionStartAt
        }
        .Where(value => value.HasValue)
        .Select(value => value!.Value)
        .OrderByDescending(value => value)
        .Select(value => (DateTimeOffset?)value)
        .FirstOrDefault();

    private static string Classify(DeviceMasterRecord device, TrackingPolicyRecord policy, DateTimeOffset now)
    {
        var latest = LatestActivity(device);
        if (latest is null)
        {
            var sources = new[]
            {
                device.LastUsedSignals.LastPwaAuthenticationSource,
                device.LastUsedSignals.LastPwaForegroundActivitySource,
                device.LastUsedSignals.LastProtectedApiRequestSource,
                device.LastUsedSignals.LastSessionStartSource
            };
            return sources.All(source => !string.IsNullOrWhiteSpace(source)) ? "Never used" : "Unknown";
        }

        var age = now - latest.Value;
        if (age < TimeSpan.Zero) return "Unknown";
        if (age <= TimeSpan.FromHours(policy.ActiveWithinHours)) return "Active today";
        if (age <= TimeSpan.FromDays(policy.InactiveAfterDays)) return "Recently active";
        if (age <= TimeSpan.FromDays(policy.DormantAfterDays)) return "Inactive";
        return "Dormant";
    }

    private static TrackingPolicyResponse Map(TrackingPolicyRecord policy) =>
        new(
            policy.TenantId,
            policy.WorkspaceId,
            policy.ActiveWithinHours,
            policy.InactiveAfterDays,
            policy.DormantAfterDays,
            policy.RetentionDays,
            policy.UpdatedAt);

    private (Guid UserId, string Name, string Role) GetActor()
    {
        var name = User.Identity?.Name ?? User.FindFirstValue(ClaimTypes.Email) ?? "Portal administrator";
        var role = User.FindFirstValue(ClaimTypes.Role) ?? "Portal administrator";
        var userId = Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var parsed)
            ? parsed
            : Guid.Empty;
        return (userId, name, role);
    }

    private static bool HasScope(Guid tenantId, Guid workspaceId) =>
        tenantId != Guid.Empty && workspaceId != Guid.Empty;

    private BadRequestObjectResult MissingScope() =>
        BadRequest(new { message = "X-Tenant-Id and X-Workspace-Id headers are required." });
}
