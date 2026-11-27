using System.ComponentModel.DataAnnotations;

namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Details for evaluating a person's requested work-app action.</summary>
public sealed record AccessEvaluationRequest
{
    public required Guid DeviceId { get; init; }
    public required Guid TenantId { get; init; }
    public required Guid WorkspaceId { get; init; }
    public required Guid UserId { get; init; }

    [Required, StringLength(120)]
    public required string RequestedAppId { get; init; }

    [Required, StringLength(100)]
    public required string RequestedAction { get; init; }

    [Required, StringLength(200)]
    public required string ActorDisplayName { get; init; }
}
