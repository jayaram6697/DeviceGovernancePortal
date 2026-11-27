using System.ComponentModel.DataAnnotations;

namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Request to suspend or revoke a device with an audit reason.</summary>
public sealed record DeviceLifecycleActionRequest
{
    [Required]
    public required string Action { get; init; }

    [Required, StringLength(500, MinimumLength = 12)]
    public required string Reason { get; init; }
}
