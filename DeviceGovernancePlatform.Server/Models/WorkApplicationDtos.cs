using System.ComponentModel.DataAnnotations;

namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Fields used to register a work application.</summary>
public sealed record CreateWorkApplicationRequest
{
    [Required, StringLength(100)]
    public required string Name { get; init; }

    [Required, StringLength(2048)]
    public required string WebAddress { get; init; }

    [Required, StringLength(120), RegularExpression("^[A-Za-z0-9._:-]+$")]
    public required string AppId { get; init; }

    [Required, MinLength(1)]
    public required IReadOnlyList<string> AllowedWorkspaces { get; init; }

    public IReadOnlyList<string> ApiScopes { get; init; } = [];
}

/// <summary>Fields used to update a registered work application.</summary>
public sealed record UpdateWorkApplicationRequest
{
    [Required, StringLength(100)]
    public required string Name { get; init; }

    [Required, StringLength(2048)]
    public required string WebAddress { get; init; }

    [Required, StringLength(120), RegularExpression("^[A-Za-z0-9._:-]+$")]
    public required string AppId { get; init; }

    [Required, MinLength(1)]
    public required IReadOnlyList<string> AllowedWorkspaces { get; init; }

    public IReadOnlyList<string> ApiScopes { get; init; } = [];
}

/// <summary>A short reason for disabling a work application.</summary>
public sealed record DisableWorkApplicationRequest
{
    [Required, StringLength(250), MinLength(3)]
    public required string Reason { get; init; }
}

/// <summary>A work application visible to its owning tenant.</summary>
public sealed record WorkApplicationResponse(
    Guid Id,
    string DisplayId,
    string Name,
    string WebAddress,
    string AppId,
    IReadOnlyList<string> AllowedWorkspaces,
    IReadOnlyList<string> ApiScopes,
    bool IsEnabled,
    int DevicesUsedInLast30Days,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

/// <summary>An audit event or recent device use associated with a work application.</summary>
public sealed record WorkApplicationActivityResponse(
    string Id,
    string Type,
    string Description,
    DateTimeOffset OccurredAt,
    string Source);
