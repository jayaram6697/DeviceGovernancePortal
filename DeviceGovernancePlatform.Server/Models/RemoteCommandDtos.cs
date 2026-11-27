using System.ComponentModel.DataAnnotations;

namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Request to send a supported command to one enrolled device.</summary>
public sealed record CreateRemoteCommandRequest
{
    [Required, RegularExpression("(?i)^(SYNC|LOCK|RETIRE|WIPE)$")]
    public required string Command { get; init; }

    [Required, StringLength(500, MinimumLength = 1)]
    public required string Reason { get; init; }

    [StringLength(200)]
    public string DeviceNameConfirmation { get; init; } = "";
}

/// <summary>Reason for a second administrator's command approval.</summary>
public sealed record ApproveRemoteCommandRequest
{
    [Required, StringLength(500, MinimumLength = 1)]
    public required string Reason { get; init; }
}

/// <summary>Command status and device details returned to the command console.</summary>
public sealed record RemoteCommandResponse(
    Guid Id,
    Guid DeviceId,
    string DeviceDisplayId,
    string DeviceName,
    string OwnerDisplayName,
    string ProviderId,
    string Command,
    string Reason,
    string Status,
    string ProviderOperationId,
    string FailureReason,
    Guid CorrelationId,
    string RequestedBy,
    DateTimeOffset RequestedAt,
    DateTimeOffset UpdatedAt,
    bool RequiresSecondApproval,
    string SecondApprovalStatus,
    string SecondApprovedBy,
    bool CanApprove);
