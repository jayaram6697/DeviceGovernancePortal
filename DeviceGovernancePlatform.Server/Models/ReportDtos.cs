using System.ComponentModel.DataAnnotations;

namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Filters and format for creating a workspace report.</summary>
public sealed record CreateReportExportRequest
{
    [Required, MaxLength(50)]
    public required string ReportType { get; init; }

    [Required, MaxLength(10)]
    public required string Format { get; init; }

    [MaxLength(200)]
    public string? Search { get; init; }

    [MaxLength(50)]
    public string? Status { get; init; }

    public DateTimeOffset? From { get; init; }
    public DateTimeOffset? To { get; init; }
}

/// <summary>Metadata for one generated report file.</summary>
public sealed record ReportExportHistoryResponse(
    Guid Id,
    string ReportType,
    string Format,
    string FiltersJson,
    int RowCount,
    string FileName,
    Guid CorrelationId,
    string RequestedBy,
    DateTimeOffset GeneratedAt);

/// <summary>A generated report file and its persisted history entry.</summary>
public sealed record ReportFileResponse(
    string FileName,
    string ContentType,
    byte[] Content,
    ReportExportHistoryResponse History);
