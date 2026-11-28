using System.Text;
using System.Text.Json;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/admin")]
public sealed class AdminDevicesController(DataContext dataContext) : ControllerBase
{
    [HttpGet("dashboard")]
    [ProducesResponseType<DashboardMetricsDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<DashboardMetricsDto>> GetDashboardMetrics(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();

        var devices = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var auditRecords = await dataContext.AuditRecords
            .AsNoTracking()
            .Where(record => record.TenantId == tenantId && record.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;

        var lastSuccessfulSyncAt = auditRecords
            .Where(record => record.Action.Contains("sync", StringComparison.OrdinalIgnoreCase)
                && record.Outcome.Contains("success", StringComparison.OrdinalIgnoreCase))
            .OrderByDescending(record => record.OccurredAt)
            .Select(record => (DateTimeOffset?)record.OccurredAt)
            .FirstOrDefault();
        var latestDeviceSyncAt = devices
            .Select(device => device.LastUsedSignals.LastMdmCloudSyncAt)
            .Where(timestamp => timestamp.HasValue)
            .Select(timestamp => timestamp!.Value)
            .OrderByDescending(timestamp => timestamp)
            .Select(timestamp => (DateTimeOffset?)timestamp)
            .FirstOrDefault();
        var activityClasses = devices.Select(device => ClassifyActivity(device, now)).ToArray();

        return Ok(new DashboardMetricsDto(
            devices.Count,
            devices.Count(device => device.ApprovalState == DeviceApprovalState.Pending),
            devices.Count(device => device.ApprovalState == DeviceApprovalState.Approved),
            devices.Count(device => device.ComplianceState == DeviceComplianceState.NonCompliant),
            devices.Count(device => device.LifecycleState == DeviceLifecycleState.Suspended
                || device.ApprovalState == DeviceApprovalState.Suspended),
            devices.Count(device => device.ApprovalState == DeviceApprovalState.Revoked),
            devices.Count(device => device.LifecycleState == DeviceLifecycleState.Retired),
            activityClasses.Count(activity => activity == ActivityClassification.ActiveToday),
            activityClasses.Count(activity => activity == ActivityClassification.RecentlyActive),
            activityClasses.Count(activity => activity == ActivityClassification.Inactive),
            activityClasses.Count(activity => activity == ActivityClassification.Dormant),
            activityClasses.Count(activity => activity == ActivityClassification.NeverUsed),
            activityClasses.Count(activity => activity == ActivityClassification.Unknown),
            lastSuccessfulSyncAt ?? latestDeviceSyncAt,
            devices.Count(device => device.LastUsedSignals.LastMdmCloudSyncAt is null
                || now - device.LastUsedSignals.LastMdmCloudSyncAt.Value > TimeSpan.FromHours(1)),
            auditRecords.Count(record =>
                (record.Action.Contains("sync", StringComparison.OrdinalIgnoreCase)
                    || record.Action.Contains("integration", StringComparison.OrdinalIgnoreCase))
                && (record.Outcome.Contains("failure", StringComparison.OrdinalIgnoreCase)
                    || record.Outcome.Contains("error", StringComparison.OrdinalIgnoreCase)
                    || record.Action.Contains("failed", StringComparison.OrdinalIgnoreCase)
                    || record.Action.Contains("error", StringComparison.OrdinalIgnoreCase))),
            devices.Count(device => device.LastUsedSignals.LastMdmCloudSyncAt is null)));
    }

    [HttpGet("compliance")]
    [ProducesResponseType<CompliancePolicyDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<CompliancePolicyDto>> GetCompliancePolicy(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();

        var devices = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
            .ToListAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;
        var lastChecked = devices
            .Where(device => device.ComplianceEvaluatedAt.HasValue)
            .Select(device => device.ComplianceEvaluatedAt!.Value)
            .DefaultIfEmpty()
            .Max();
        var policyVersion = devices
            .Select(device => device.PolicyVersion)
            .FirstOrDefault(version => !string.IsNullOrWhiteSpace(version))
            ?? InMemoryDeviceGovernanceStore.CompliancePolicyVersion;

        var rules = new[]
        {
            new ComplianceRuleDto(
                "os-version",
                "Operating system version",
                "Checks that the device runs a supported version, such as iOS 17+ or Windows 11+.",
                "Required",
                "iOS 17 or newer; Windows 11 or newer",
                true,
                devices.Count(device => HasFailedRule(device, "os-version"))),
            new ComplianceRuleDto(
                "device-encryption",
                "Device encryption",
                "Checks that device storage encryption is on and reported.",
                "Required",
                "Encryption must be on and reported",
                true,
                devices.Count(device => HasFailedRule(device, "device-encryption"))),
            new ComplianceRuleDto(
                "device-information-updates",
                "Device information updates",
                "Checks that the device reported within the last 60 minutes.",
                "Recommended",
                "Within 60 minutes",
                true,
                devices.Count(device =>
                    device.ComplianceState == DeviceComplianceState.Stale
                    || device.LastUsedSignals.LastMdmCloudSyncAt is null
                    || now - device.LastUsedSignals.LastMdmCloudSyncAt.Value > TimeSpan.FromMinutes(60)))
        };

        return Ok(new CompliancePolicyDto(
            policyVersion,
            InMemoryDeviceGovernanceStore.CompliancePolicyLastChangedAt,
            lastChecked == default ? null : lastChecked,
            rules));
    }

    [HttpGet("devices")]
    [ProducesResponseType<IReadOnlyList<DeviceMasterRecord>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<DeviceMasterRecord>>> GetDevices(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var devices = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
            .OrderBy(device => device.DisplayId)
            .ToListAsync();
        return Ok(devices);
    }

    [HttpGet("devices/{id:guid}")]
    [ProducesResponseType<DeviceMasterRecord>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DeviceMasterRecord>> GetDevice(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var device = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .SingleOrDefaultAsync(record =>
                record.Id == id && record.TenantId == tenantId && record.WorkspaceId == workspaceId);
        return device is null ? NotFound() : Ok(device);
    }

    [HttpGet("devices/{id:guid}/activity")]
    [ProducesResponseType<DeviceActivityResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DeviceActivityResponse>> GetDeviceActivity(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        [FromQuery] int skip = 0,
        [FromQuery] int take = 5,
        CancellationToken cancellationToken = default)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        if (skip < 0 || take is < 1 or > 50)
        {
            return BadRequest(new { message = "Activity paging values are out of range." });
        }

        var device = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .SingleOrDefaultAsync(record =>
                record.Id == id && record.TenantId == tenantId && record.WorkspaceId == workspaceId,
                cancellationToken);
        if (device is null) return NotFound();

        var auditRecords = await dataContext.AuditRecords
            .AsNoTracking()
            .Where(record =>
                record.TenantId == tenantId
                && record.WorkspaceId == workspaceId
                && record.TargetId == device.Id)
            .ToListAsync(cancellationToken);

        var events = CreateDeviceActivityEvents(device, auditRecords)
            .OrderByDescending(activityEvent => activityEvent.OccurredAt)
            .ThenBy(activityEvent => activityEvent.Id, StringComparer.Ordinal)
            .ToArray();
        var classification = ClassifyActivity(device, DateTimeOffset.UtcNow);
        var page = events.Skip(skip).Take(take).ToArray();

        return Ok(new DeviceActivityResponse(
            classification switch
            {
                ActivityClassification.ActiveToday => "Active today",
                ActivityClassification.RecentlyActive => "Recently active",
                ActivityClassification.Inactive => "Inactive",
                ActivityClassification.Dormant => "Dormant",
                ActivityClassification.NeverUsed => "Never used",
                _ => "Unknown"
            },
            page,
            events.Length,
            skip + page.Length < events.Length));
    }

    [HttpPost("devices/{id:guid}/approve")]
    [ProducesResponseType<DeviceMasterRecord>(StatusCodes.Status200OK)]
    public Task<ActionResult<DeviceMasterRecord>> ApproveDevice(
        Guid id,
        ApprovalDecisionDto decision,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken) =>
        ApplyDecisionAsync(id, tenantId, workspaceId, decision, DeviceApprovalState.Approved, cancellationToken);

    [HttpPost("devices/{id:guid}/reject")]
    [ProducesResponseType<DeviceMasterRecord>(StatusCodes.Status200OK)]
    public Task<ActionResult<DeviceMasterRecord>> RejectDevice(
        Guid id,
        ApprovalDecisionDto decision,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken) =>
        ApplyDecisionAsync(id, tenantId, workspaceId, decision, DeviceApprovalState.Rejected, cancellationToken);

    [HttpPost("devices/{id:guid}/remediation")]
    [ProducesResponseType<DeviceMasterRecord>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<DeviceMasterRecord>> RequestRemediation(
        Guid id,
        ApprovalDecisionDto decision,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var existingDevice = await dataContext.DeviceMasterRecords.SingleOrDefaultAsync(device =>
            device.Id == id && device.TenantId == tenantId && device.WorkspaceId == workspaceId,
            cancellationToken);
        if (existingDevice is null) return NotFound();
        if (existingDevice.ApprovalState != DeviceApprovalState.Pending)
        {
            return Conflict(new { message = "Only pending devices can receive a remediation request." });
        }

        var now = DateTimeOffset.UtcNow;
        var updatedDevice = existingDevice with { UpdatedAt = now };
        dataContext.Entry(existingDevice).State = EntityState.Detached;
        dataContext.DeviceMasterRecords.Update(updatedDevice);
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = Guid.NewGuid(),
            OccurredAt = now,
            ActorUserId = Guid.Parse("99999999-9999-4999-8999-999999999999"),
            ActorDisplayName = "Mina Patel",
            ActorRole = "Customer Admin",
            Action = "Device remediation requested",
            TargetType = "Device",
            TargetId = updatedDevice.Id,
            TargetDisplayName = $"{updatedDevice.DisplayId} · {updatedDevice.DeviceName}",
            Outcome = "Review",
            Reason = BuildDecisionAuditReason(decision)
        });
        await dataContext.SaveChangesAsync(cancellationToken);
        return Ok(updatedDevice);
    }

    [HttpPost("devices/{id:guid}/lifecycle")]
    [ProducesResponseType<DeviceMasterRecord>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DeviceMasterRecord>> ApplyLifecycleAction(
        Guid id,
        DeviceLifecycleActionRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length < 12)
        {
            return BadRequest(new { message = "A reason with at least 12 characters is required." });
        }

        var action = request.Action.Trim();
        if (action is not ("Suspend" or "Revoke"))
        {
            return BadRequest(new { message = "Action must be Suspend or Revoke." });
        }

        var device = await dataContext.DeviceMasterRecords.SingleOrDefaultAsync(record =>
            record.Id == id && record.TenantId == tenantId && record.WorkspaceId == workspaceId,
            cancellationToken);
        if (device is null) return NotFound();

        var now = DateTimeOffset.UtcNow;
        var correlationId = Guid.NewGuid();
        var updatedDevice = action == "Suspend"
            ? device with { LifecycleState = DeviceLifecycleState.Suspended, UpdatedAt = now }
            : device with { ApprovalState = DeviceApprovalState.Revoked, UpdatedAt = now };
        dataContext.Entry(device).State = EntityState.Detached;
        dataContext.DeviceMasterRecords.Update(updatedDevice);
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = correlationId,
            OccurredAt = now,
            ActorUserId = Guid.Parse("99999999-9999-4999-8999-999999999999"),
            ActorDisplayName = "Mina Patel",
            ActorRole = "Customer Admin",
            Action = action == "Suspend" ? "Device suspended" : "Device revoked",
            TargetType = "Device",
            TargetId = updatedDevice.Id,
            TargetDisplayName = $"{updatedDevice.DisplayId} · {updatedDevice.DeviceName}",
            Outcome = "Success",
            Reason = request.Reason.Trim()
        });
        await dataContext.SaveChangesAsync(cancellationToken);
        return Ok(updatedDevice);
    }

    [HttpPost("devices/{id:guid}/suspend")]
    [ProducesResponseType<DeviceMasterRecord>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<ActionResult<DeviceMasterRecord>> SuspendDevice(
        Guid id,
        DeviceActionReasonRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken) =>
        ApplyLifecycleAction(
            id,
            new DeviceLifecycleActionRequest { Action = "Suspend", Reason = request.Reason },
            tenantId,
            workspaceId,
            cancellationToken);

    [HttpPost("devices/{id:guid}/revoke")]
    [ProducesResponseType<DeviceMasterRecord>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<ActionResult<DeviceMasterRecord>> RevokeDevice(
        Guid id,
        DeviceActionReasonRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken) =>
        ApplyLifecycleAction(
            id,
            new DeviceLifecycleActionRequest { Action = "Revoke", Reason = request.Reason },
            tenantId,
            workspaceId,
            cancellationToken);

    [HttpGet("audit-logs")]
    [ProducesResponseType<IReadOnlyList<AuditRecord>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AuditRecord>>> GetAuditLogs(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var records = await dataContext.AuditRecords
            .AsNoTracking()
            .Where(record => record.TenantId == tenantId && record.WorkspaceId == workspaceId)
            .OrderByDescending(record => record.OccurredAt)
            .ToListAsync(cancellationToken);
        return Ok(records);
    }

    [HttpGet("audit-logs/page")]
    [ProducesResponseType<AuditLogPageResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AuditLogPageResponse>> GetAuditLogPage(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        [FromQuery] string? search = null,
        [FromQuery] string? outcome = null,
        [FromQuery] string? action = null,
        [FromQuery] string? actor = null,
        [FromQuery] DateTimeOffset? from = null,
        [FromQuery] DateTimeOffset? to = null,
        CancellationToken cancellationToken = default)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var query = FilterAuditLogs(tenantId, workspaceId, search, outcome, action, actor, from, to);
        var totalCount = await query.CountAsync(cancellationToken);
        var records = await query
            .OrderByDescending(record => record.OccurredAt)
            .ThenByDescending(record => record.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(record => MapAuditEntry(record))
            .ToListAsync(cancellationToken);
        return Ok(new AuditLogPageResponse(records, page, pageSize, totalCount));
    }

    [HttpGet("audit-logs/{id:guid}")]
    [ProducesResponseType<AuditLogEntryResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AuditLogEntryResponse>> GetAuditLogEntry(
        Guid id,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var record = await dataContext.AuditRecords
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id
                && item.TenantId == tenantId
                && item.WorkspaceId == workspaceId, cancellationToken);
        return record is null ? NotFound() : Ok(MapAuditEntry(record));
    }

    [HttpGet("audit-logs/integrity")]
    [ProducesResponseType<AuditIntegrityResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AuditIntegrityResponse>> VerifyAuditIntegrity(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var records = await dataContext.AuditRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
            .OrderBy(item => item.OccurredAt)
            .ThenBy(item => item.Id)
            .ToListAsync(cancellationToken);
        var previousHash = string.Empty;
        foreach (var record in records)
        {
            var actualHash = DataContext.ComputeAuditHash(record, previousHash);
            if (record.PreviousHash != previousHash || record.EntryHash != actualHash)
            {
                return Ok(new AuditIntegrityResponse(
                    false, records.IndexOf(record), record.Id.ToString(), previousHash));
            }
            previousHash = actualHash;
        }
        return Ok(new AuditIntegrityResponse(true, records.Count, null, previousHash));
    }

    [HttpGet("audit-logs/export")]
    [Produces("text/csv", "application/json")]
    public async Task<IActionResult> ExportAuditLogs(
        [FromQuery] string? format,
        [FromQuery] string? search,
        [FromQuery] string? outcome,
        [FromQuery] string? action,
        [FromQuery] string? actor,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();
        var exportFormat = format?.Trim().ToLowerInvariant();
        if (exportFormat is not ("csv" or "json"))
        {
            return BadRequest(new { message = "Format must be csv or json." });
        }

        var now = DateTimeOffset.UtcNow;
        var correlationId = Guid.NewGuid();
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = correlationId,
            OccurredAt = now,
            ActorUserId = Guid.Parse("99999999-9999-4999-8999-999999999999"),
            ActorDisplayName = "Customer IT Admin",
            ActorRole = "Customer Admin",
            Action = "AUDIT_EXPORT_GENERATED",
            TargetType = "AuditLog",
            TargetId = workspaceId,
            TargetDisplayName = $"{exportFormat.ToUpperInvariant()} audit export",
            Outcome = "SUCCESS",
            Reason = $"Audit export generated in {exportFormat.ToUpperInvariant()} format."
        });
        await dataContext.SaveChangesAsync(cancellationToken);

        var records = await FilterAuditLogs(
                tenantId, workspaceId, search, outcome, action, actor, from, to)
            .AsNoTracking()
            .OrderBy(record => record.OccurredAt)
            .ThenBy(record => record.Id)
            .Select(record => new AuditExportRow(
                record.Id,
                record.OccurredAt,
                record.ActorDisplayName,
                record.Action,
                record.TargetId,
                record.Outcome,
                record.Reason,
                record.CorrelationId,
                record.PreviousHash,
                record.EntryHash))
            .ToListAsync(cancellationToken);

        var generatedAt = DateTimeOffset.UtcNow;
        var watermark = $"GateLogiq audit export · {tenantId:D} · {workspaceId:D} · {generatedAt:O}";
        if (exportFormat == "json")
        {
            var json = JsonSerializer.Serialize(new
            {
                watermark,
                generatedAtUtc = generatedAt,
                filters = new { search, outcome, action, actor, from, to },
                records
            }, new JsonSerializerOptions { WriteIndented = true });
            return File(Encoding.UTF8.GetBytes(json), "application/json", "device_governance_audit.json");
        }

        var csv = new StringBuilder();
        csv.Append("# WATERMARKED AUDIT EXPORT: ").AppendLine(CsvField(watermark));
        csv.Append("# Filters: ").AppendLine(CsvField($"search={search}; outcome={outcome}; action={action}; actor={actor}; from={from:O}; to={to:O}"));
        csv.AppendLine("AuditId,OccurredAtUtc,Actor,Action,TargetId,Result,Reason,CorrelationId,PreviousHash,EntryHash");
        foreach (var record in records)
        {
            csv.Append(CsvField(record.AuditId.ToString())).Append(',')
                .Append(CsvField(record.OccurredAtUtc.UtcDateTime.ToString("O"))).Append(',')
                .Append(CsvField(record.Actor)).Append(',')
                .Append(CsvField(record.Action)).Append(',')
                .Append(CsvField(record.TargetId.ToString())).Append(',')
                .Append(CsvField(record.Result)).Append(',')
                .Append(CsvField(record.ReasonCode)).Append(',')
                .Append(CsvField(record.CorrelationId.ToString())).Append(',')
                .Append(CsvField(record.PreviousHash)).Append(',')
                .Append(CsvField(record.EntryHash)).AppendLine();
        }
        return File(Encoding.UTF8.GetBytes(csv.ToString()), "text/csv; charset=utf-8", "device_governance_audit.csv");
    }

    private IQueryable<AuditRecord> FilterAuditLogs(
        Guid tenantId,
        Guid workspaceId,
        string? search,
        string? outcome,
        string? action,
        string? actor,
        DateTimeOffset? from,
        DateTimeOffset? to)
    {
        var query = dataContext.AuditRecords
            .Where(record => record.TenantId == tenantId && record.WorkspaceId == workspaceId);
        if (!string.IsNullOrWhiteSpace(outcome) && outcome != "All")
        {
            query = query.Where(record => record.Outcome == outcome);
        }
        if (!string.IsNullOrWhiteSpace(action) && action != "All")
        {
            query = query.Where(record => record.Action == action);
        }
        if (!string.IsNullOrWhiteSpace(actor))
        {
            query = query.Where(record => record.ActorDisplayName.Contains(actor));
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            query = query.Where(record =>
                record.ActorDisplayName.Contains(search)
                || record.Action.Contains(search)
                || record.TargetDisplayName.Contains(search)
                || record.Reason.Contains(search));
        }
        if (from is not null) query = query.Where(record => record.OccurredAt >= from);
        if (to is not null) query = query.Where(record => record.OccurredAt <= to);
        return query;
    }

    private static AuditLogEntryResponse MapAuditEntry(AuditRecord record) =>
        new(
            record.Id,
            record.CorrelationId,
            record.OccurredAt,
            record.ActorDisplayName,
            record.ActorRole,
            record.Action,
            record.TargetType,
            record.TargetId,
            record.TargetDisplayName,
            record.Outcome,
            record.Reason,
            record.PreviousHash,
            record.EntryHash);

    private async Task<ActionResult<DeviceMasterRecord>> ApplyDecisionAsync(
        Guid id,
        Guid tenantId,
        Guid workspaceId,
        ApprovalDecisionDto decision,
        DeviceApprovalState approvalState,
        CancellationToken cancellationToken)
    {
        if (!HasScope(tenantId, workspaceId)) return MissingScope();

        var existingDevice = await dataContext.DeviceMasterRecords.SingleOrDefaultAsync(device =>
            device.Id == id && device.TenantId == tenantId && device.WorkspaceId == workspaceId,
            cancellationToken);
        if (existingDevice is null) return NotFound();
        if (existingDevice.ApprovalState != DeviceApprovalState.Pending)
        {
            return Conflict(new { message = "Only pending devices can receive an approval decision." });
        }

        var now = DateTimeOffset.UtcNow;
        var updatedDevice = existingDevice with { ApprovalState = approvalState, UpdatedAt = now };
        dataContext.Entry(existingDevice).State = EntityState.Detached;
        dataContext.DeviceMasterRecords.Update(updatedDevice);
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = Guid.NewGuid(),
            OccurredAt = now,
            ActorUserId = Guid.Parse("99999999-9999-4999-8999-999999999999"),
            ActorDisplayName = "Mina Patel",
            ActorRole = "Customer Admin",
            Action = approvalState == DeviceApprovalState.Approved ? "Device approved" : "Device rejected",
            TargetType = "Device",
            TargetId = updatedDevice.Id,
            TargetDisplayName = $"{updatedDevice.DisplayId} · {updatedDevice.DeviceName}",
            Outcome = "Success",
            Reason = BuildDecisionAuditReason(decision)
        });

        await dataContext.SaveChangesAsync(cancellationToken);
        return Ok(updatedDevice);
    }

    private static string BuildDecisionAuditReason(ApprovalDecisionDto decision)
    {
        var details = new List<string>();
        if (decision.ExpiresAt is { } expiresAt)
        {
            details.Add($"Expires at {expiresAt.UtcDateTime:O} UTC");
        }
        if (!string.IsNullOrWhiteSpace(decision.WorkspaceScope))
        {
            details.Add($"Workspace scope: {decision.WorkspaceScope.Trim()}");
        }
        if (!string.IsNullOrWhiteSpace(decision.ApplicationScope))
        {
            details.Add($"Application scope: {decision.ApplicationScope.Trim()}");
        }

        return details.Count == 0
            ? decision.Reason.Trim()
            : $"{decision.Reason.Trim()} ({string.Join("; ", details)})";
    }

    private static bool HasScope(Guid tenantId, Guid workspaceId) =>
        tenantId != Guid.Empty && workspaceId != Guid.Empty;

    private static bool HasFailedRule(DeviceMasterRecord device, string ruleId) =>
        device.FailedComplianceRuleIds
            .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Contains(ruleId, StringComparer.OrdinalIgnoreCase);

    private static IEnumerable<DeviceActivityEventDto> CreateDeviceActivityEvents(
        DeviceMasterRecord device,
        IEnumerable<AuditRecord> auditRecords)
    {
        var signals = device.LastUsedSignals;
        var deviceId = device.Id.ToString("N");
        var managementSource = device.MdmProvider == "Intune" ? "Microsoft Intune" : device.MdmProvider;

        foreach (var activityEvent in new[]
        {
            CreateSignalEvent(deviceId, "mdm-sync", "MDM sync", "Last synced with MDM",
                "Device information was refreshed by its management provider.",
                signals.LastMdmCloudSyncAt, managementSource),
            CreateSignalEvent(deviceId, "device-check-in", "Device check-in", "Device checked in",
                "The device reported to its management service.",
                signals.LastHardwareDeviceCheckInAt, managementSource),
            CreateSignalEvent(deviceId, "sign-in", "Sign-in", "Signed in to a work app",
                "The assigned user signed in to a work app.",
                signals.LastPwaAuthenticationAt, "Company sign-in"),
            CreateSignalEvent(deviceId, "app-used", "Work app used", "Work app used",
                "Activity was recorded in a work app.",
                signals.LastPwaForegroundActivityAt, "Work app"),
            CreateSignalEvent(deviceId, "data-request", "Data request", "Work app requested data",
                "A work app requested protected information.",
                signals.LastProtectedApiRequestAt, "App server"),
            CreateSignalEvent(deviceId, "session-started", "Session started", "Work app session started",
                "A session began in a work app.",
                signals.LastSessionStartAt, "Work app"),
            CreateSignalEvent(deviceId, "sign-out", "Sign-out", "Signed out",
                "A sign-out was recorded for a work session.",
                signals.LastExplicitLogoutAt, "Company sign-in")
        })
        {
            if (activityEvent is not null) yield return activityEvent;
        }

        foreach (var record in auditRecords)
        {
            var normalizedAction = record.Action.ToLowerInvariant();
            var type = normalizedAction.Contains("approv", StringComparison.Ordinal)
                || normalizedAction.Contains("reject", StringComparison.Ordinal)
                || normalizedAction.Contains("access request", StringComparison.Ordinal)
                ? "Approval decision"
                : normalizedAction.Contains("compliance", StringComparison.Ordinal)
                    ? "Compliance change"
                    : normalizedAction.Contains("suspend", StringComparison.Ordinal)
                        || normalizedAction.Contains("revoke", StringComparison.Ordinal)
                        || normalizedAction.Contains("retire", StringComparison.Ordinal)
                        || normalizedAction.Contains("status", StringComparison.Ordinal)
                        ? "Status change"
                        : "Other";
            var name = type switch
            {
                "Approval decision" => "Device approval decision",
                "Compliance change" => "Device security status changed",
                "Status change" => "Device status changed",
                _ => "Device activity recorded"
            };

            yield return new DeviceActivityEventDto(
                record.Id.ToString("N"),
                type,
                name,
                $"{record.ActorDisplayName} recorded {record.Action.ToLowerInvariant()}.",
                record.OccurredAt,
                "Governance portal",
                $"Recorded by {record.ActorDisplayName} ({record.ActorRole}). Outcome: {record.Outcome}. Reason: {record.Reason}");
        }
    }

    private static DeviceActivityEventDto? CreateSignalEvent(
        string deviceId,
        string idSuffix,
        string type,
        string name,
        string description,
        DateTimeOffset? occurredAt,
        string source)
    {
        if (occurredAt is null) return null;

        return new DeviceActivityEventDto(
            $"signal-{deviceId}-{idSuffix}",
            type,
            name,
            description,
            occurredAt.Value,
            source,
            $"Recorded by {source}.");
    }

    private static ActivityClassification ClassifyActivity(DeviceMasterRecord device, DateTimeOffset now)
    {
        var signals = device.LastUsedSignals;
        var activityTimes = new[]
        {
            signals.LastPwaAuthenticationAt,
            signals.LastPwaForegroundActivityAt,
            signals.LastProtectedApiRequestAt,
            signals.LastSessionStartAt
        }.Where(timestamp => timestamp.HasValue).Select(timestamp => timestamp!.Value).ToArray();

        if (activityTimes.Length == 0)
        {
            var sources = new[]
            {
                signals.LastPwaAuthenticationSource,
                signals.LastPwaForegroundActivitySource,
                signals.LastProtectedApiRequestSource,
                signals.LastSessionStartSource
            };
            return sources.All(source => !string.IsNullOrWhiteSpace(source))
                ? ActivityClassification.NeverUsed
                : ActivityClassification.Unknown;
        }

        var age = now - activityTimes.Max();
        if (age <= TimeSpan.FromHours(24)) return ActivityClassification.ActiveToday;
        if (age <= TimeSpan.FromDays(7)) return ActivityClassification.RecentlyActive;
        if (age <= TimeSpan.FromDays(30)) return ActivityClassification.Inactive;
        return ActivityClassification.Dormant;
    }

    private enum ActivityClassification
    {
        ActiveToday,
        RecentlyActive,
        Inactive,
        Dormant,
        NeverUsed,
        Unknown
    }

    private BadRequestObjectResult MissingScope() =>
        BadRequest(new { message = "X-Tenant-Id and X-Workspace-Id headers are required." });

    private static string CsvField(string value)
    {
        var safeValue = value.Length > 0 && value[0] is '=' or '+' or '-' or '@'
            ? $"'{value}"
            : value;
        return $"\"{safeValue.Replace("\"", "\"\"")}\"";
    }

    private sealed record AuditExportRow(
        Guid AuditId,
        DateTimeOffset OccurredAtUtc,
        string Actor,
        string Action,
        Guid TargetId,
        string Result,
        string ReasonCode,
        Guid CorrelationId,
        string PreviousHash,
        string EntryHash);
}