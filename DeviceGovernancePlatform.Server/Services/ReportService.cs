using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class ReportService(DataContext dataContext, IHttpContextAccessor httpContextAccessor)
    : IReportService
{
    private static readonly HashSet<string> ReportTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "devices", "approvals", "compliance", "activity", "commands",
        "integrations", "audit", "alerts", "applications", "people"
    };

    public async Task<IReadOnlyList<ReportExportHistoryResponse>> GetHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        CancellationToken cancellationToken)
    {
        var records = await dataContext.ReportExportRecords
            .AsNoTracking()
            .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
            .OrderByDescending(item => item.GeneratedAt)
            .Take(25)
            .ToListAsync(cancellationToken);
        return records.Select(Map).ToArray();
    }

    public async Task<ReportFileResponse> ExportAsync(
        Guid tenantId,
        Guid workspaceId,
        CreateReportExportRequest request,
        CancellationToken cancellationToken)
    {
        var reportType = request.ReportType.Trim().ToLowerInvariant();
        var format = request.Format.Trim().ToLowerInvariant();
        if (!ReportTypes.Contains(reportType))
        {
            throw new ArgumentException("Choose a report from the available list.");
        }
        if (format is not ("csv" or "json"))
        {
            throw new ArgumentException("Choose CSV or JSON format.");
        }
        if (request.From is not null && request.To is not null && request.From > request.To)
        {
            throw new ArgumentException("The start date must be before the end date.");
        }

        var rows = await BuildRowsAsync(tenantId, workspaceId, reportType, cancellationToken);
        var filtered = rows.Where(row =>
                (string.IsNullOrWhiteSpace(request.Status) || request.Status == "All"
                    || string.Equals(row.Status, request.Status, StringComparison.OrdinalIgnoreCase))
                && (string.IsNullOrWhiteSpace(request.Search)
                    || row.Cells.Any(value => value.Contains(request.Search, StringComparison.OrdinalIgnoreCase)))
                && (request.From is null || row.OccurredAt is null || row.OccurredAt >= request.From)
                && (request.To is null || row.OccurredAt is null || row.OccurredAt <= request.To))
            .Take(10_000)
            .ToArray();

        var generatedAt = DateTimeOffset.UtcNow;
        var correlationId = Guid.NewGuid();
        var fileName = $"gatelogiq_{reportType}_{generatedAt:yyyyMMdd_HHmmss}.{format}";
        var filterJson = JsonSerializer.Serialize(new
        {
            request.Search,
            request.Status,
            request.From,
            request.To
        });
        var actor = httpContextAccessor.HttpContext?.User;
        var requestedBy = actor?.Identity?.IsAuthenticated == true
            ? actor.Identity.Name ?? actor.FindFirstValue(ClaimTypes.Email) ?? "Administrator"
            : "Development operator";
        var record = new ReportExportRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            ReportType = reportType,
            Format = format,
            FiltersJson = filterJson,
            RowCount = filtered.Length,
            FileName = fileName,
            CorrelationId = correlationId,
            RequestedBy = requestedBy,
            GeneratedAt = generatedAt
        };
        dataContext.ReportExportRecords.Add(record);
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = correlationId,
            OccurredAt = generatedAt,
            ActorUserId = Guid.TryParse(actor?.FindFirstValue(ClaimTypes.NameIdentifier), out var actorId)
                ? actorId
                : Guid.Parse("99999999-9999-4999-8999-999999999999"),
            ActorDisplayName = requestedBy,
            ActorRole = actor?.FindFirstValue(ClaimTypes.Role) ?? "Development operator",
            Action = "Report export generated",
            TargetType = "Report",
            TargetId = record.Id,
            TargetDisplayName = fileName,
            Outcome = "Success",
            Reason = $"Generated {reportType} report in {format.ToUpperInvariant()} format."
        });
        await dataContext.SaveChangesAsync(cancellationToken);

        var content = format == "csv"
            ? Encoding.UTF8.GetBytes(ToCsv(filtered, reportType))
            : JsonSerializer.SerializeToUtf8Bytes(new
            {
                generatedAtUtc = generatedAt,
                correlationId,
                reportType,
                filters = JsonSerializer.Deserialize<JsonElement>(filterJson),
                records = filtered.Select(row => new { row.Cells, row.Status, row.OccurredAt })
            }, new JsonSerializerOptions { WriteIndented = true });
        return new ReportFileResponse(
            fileName,
            format == "csv" ? "text/csv; charset=utf-8" : "application/json",
            content,
            Map(record));
    }

    private async Task<IReadOnlyList<ReportRow>> BuildRowsAsync(
        Guid tenantId,
        Guid workspaceId,
        string reportType,
        CancellationToken cancellationToken)
    {
        if (reportType is "devices" or "approvals" or "compliance" or "activity" or "people")
        {
            var devices = await dataContext.DeviceMasterRecords.AsNoTracking()
                .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
                .OrderBy(item => item.DisplayId)
                .Take(10_000)
                .ToListAsync(cancellationToken);
            return reportType switch
            {
                "devices" => devices.Select(device => Row(
                    [device.DisplayId, device.DeviceName, device.DeviceType, device.OwnerDisplayName,
                        device.OwnerEmail, device.WorkspaceName, device.MdmProvider, device.ApprovalState.ToString(),
                        device.ComplianceState.ToString(), device.LifecycleState.ToString()],
                    device.ApprovalState.ToString(), device.UpdatedAt)).ToArray(),
                "approvals" => devices.Select(device => Row(
                    [device.DisplayId, device.DeviceName, device.OwnerDisplayName, device.OwnerEmail,
                        device.ApprovalState.ToString(), device.ApprovalRequestedAt?.ToUniversalTime().ToString("O") ?? "",
                        device.WorkspaceName],
                    device.ApprovalState.ToString(), device.ApprovalRequestedAt)).ToArray(),
                "compliance" => devices.Select(device => Row(
                    [device.DisplayId, device.DeviceName, device.OwnerDisplayName, device.ComplianceState.ToString(),
                        device.ComplianceFixSuggestion, device.PolicyVersion, device.ComplianceEvaluatedAt?.ToUniversalTime().ToString("O") ?? ""],
                    device.ComplianceState.ToString(), device.ComplianceEvaluatedAt)).ToArray(),
                "activity" => BuildActivityRows(devices),
                _ => devices.Select(device => Row(
                    [device.OwnerUserId.ToString(), device.OwnerDisplayName, device.OwnerEmail, device.WorkspaceName],
                    "Active", device.UpdatedAt)).DistinctBy(row => row.Cells[0]).ToArray()
            };
        }

        return reportType switch
        {
            "commands" => (await dataContext.RemoteCommandRecords.AsNoTracking()
                .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
                .OrderByDescending(item => item.RequestedAt).Take(10_000).ToListAsync(cancellationToken))
                .Select(item => Row([item.RequestedBy, item.DeviceId.ToString(), item.Command, item.Reason,
                    item.Status, item.ProviderOperationId, item.FailureReason, item.CorrelationId.ToString()],
                    item.Status, item.RequestedAt)).ToArray(),
            "integrations" => (await dataContext.MdmSyncHistoryRecords.AsNoTracking()
                .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
                .OrderByDescending(item => item.OccurredAt).Take(10_000).ToListAsync(cancellationToken))
                .Select(item => Row([item.ProviderId, item.ActorDisplayName, item.Outcome,
                    item.DevicesUpdated.ToString(CultureInfo.InvariantCulture), item.ErrorMessage, item.CorrelationId.ToString()],
                    item.Outcome, item.OccurredAt)).ToArray(),
            "audit" => (await dataContext.AuditRecords.AsNoTracking()
                .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
                .OrderByDescending(item => item.OccurredAt).Take(10_000).ToListAsync(cancellationToken))
                .Select(item => Row([item.ActorDisplayName, item.ActorRole, item.Action, item.TargetDisplayName,
                    item.Outcome, item.Reason, item.CorrelationId.ToString(), item.EntryHash],
                    item.Outcome, item.OccurredAt)).ToArray(),
            "alerts" => (await dataContext.WorkspaceAlertRecords.AsNoTracking()
                .Where(item => item.TenantId == tenantId && item.WorkspaceId == workspaceId)
                .OrderByDescending(item => item.OccurredAt).Take(10_000).ToListAsync(cancellationToken))
                .Select(item => Row([item.AlertType, item.Title, item.Description, item.TargetDisplayName,
                    item.Status, item.CorrelationId.ToString()],
                    item.Status, item.OccurredAt)).ToArray(),
            "applications" => (await dataContext.WorkApplications.AsNoTracking()
                .Where(item => item.TenantId == tenantId && item.AllowedWorkspaceIds.Contains(workspaceId.ToString()))
                .OrderBy(item => item.Name).Take(10_000).ToListAsync(cancellationToken))
                .Select(item => Row([item.Name, item.WebAddress, item.AppId,
                    item.AllowedWorkspaceIds, item.IsEnabled ? "Active" : "Disabled"],
                    item.IsEnabled ? "Active" : "Disabled", item.UpdatedAt)).ToArray(),
            _ => throw new ArgumentException("Choose a report from the available list.")
        };
    }

    private static IReadOnlyList<ReportRow> BuildActivityRows(IReadOnlyList<DeviceMasterRecord> devices)
    {
        var rows = new List<ReportRow>();
        foreach (var device in devices)
        {
            var signals = device.LastUsedSignals;
            Add("Last MDM sync", signals.LastMdmCloudSyncAt, signals.LastMdmCloudSyncSource);
            Add("Last device check-in", signals.LastHardwareDeviceCheckInAt, signals.LastHardwareDeviceCheckInSource);
            Add("Last work app sign-in", signals.LastPwaAuthenticationAt, signals.LastPwaAuthenticationSource);
            Add("Last work app use", signals.LastPwaForegroundActivityAt, signals.LastPwaForegroundActivitySource);
            Add("Last app data request", signals.LastProtectedApiRequestAt, signals.LastProtectedApiRequestSource);
            Add("Last session start", signals.LastSessionStartAt, signals.LastSessionStartSource);
            Add("Last sign-out", signals.LastExplicitLogoutAt, signals.LastExplicitLogoutSource);

            void Add(string name, DateTimeOffset? occurredAt, string source)
            {
                if (occurredAt is null) return;
                rows.Add(Row([device.DisplayId, device.DeviceName, name, occurredAt.Value.ToUniversalTime().ToString("O"), source],
                    "Recorded", occurredAt));
            }
        }
        return rows;
    }

    private static ReportRow Row(string[] cells, string status, DateTimeOffset? occurredAt) =>
        new(cells, status, occurredAt);

    private static string ToCsv(IReadOnlyList<ReportRow> rows, string reportType)
    {
        var headers = reportType switch
        {
            "devices" => new[] { "Device ID", "Device", "Type", "Owner", "Email", "Workspace", "MDM provider", "Approval", "Compliance", "Status" },
            "approvals" => new[] { "Device ID", "Device", "Owner", "Email", "Approval", "Requested at UTC", "Workspace" },
            "compliance" => new[] { "Device ID", "Device", "Owner", "Compliance", "Next step", "Policy version", "Checked at UTC" },
            "activity" => new[] { "Device ID", "Device", "Activity", "When UTC", "Source" },
            "commands" => new[] { "Requested by", "Device ID", "Command", "Reason", "Status", "Provider operation", "Failure reason", "Correlation ID" },
            "integrations" => new[] { "Provider", "Requested by", "Result", "Devices updated", "Error", "Correlation ID" },
            "audit" => new[] { "Person", "Role", "Action", "Target", "Result", "Reason", "Correlation ID", "Integrity hash" },
            "alerts" => new[] { "Type", "Alert", "Description", "Target", "Status", "Correlation ID" },
            "applications" => new[] { "Work app", "Web address", "App ID", "Allowed workspaces", "Status" },
            _ => new[] { "User ID", "Person", "Email", "Workspace" }
        };
        var csv = new StringBuilder();
        csv.AppendLine(string.Join(',', headers.Select(CsvField)));
        foreach (var row in rows)
        {
            csv.AppendLine(string.Join(',', row.Cells.Select(CsvField)));
        }
        return csv.ToString();
    }

    private static string CsvField(string value)
    {
        var safeValue = value.Length > 0 && value[0] is '=' or '+' or '-' or '@' ? $"'{value}" : value;
        return $"\"{safeValue.Replace("\"", "\"\"")}\"";
    }

    private static ReportExportHistoryResponse Map(ReportExportRecord record) =>
        new(record.Id, record.ReportType, record.Format, record.FiltersJson, record.RowCount,
            record.FileName, record.CorrelationId, record.RequestedBy, record.GeneratedAt);

    private sealed record ReportRow(string[] Cells, string Status, DateTimeOffset? OccurredAt);
}
