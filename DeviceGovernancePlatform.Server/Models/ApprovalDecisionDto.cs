using System.ComponentModel.DataAnnotations;
using System.Collections.Generic;

namespace DeviceGovernancePlatform.Server.Models;

public sealed record ApprovalDecisionDto : IValidatableObject
{
    [Required]
    [StringLength(500)]
    public string Reason { get; init; } = string.Empty;

    public DateTimeOffset? ExpiresAt { get; init; }

    [StringLength(100)]
    public string? WorkspaceScope { get; init; }

    [StringLength(150)]
    public string? ApplicationScope { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if ((Reason?.Trim().Length ?? 0) < 12)
        {
            yield return new ValidationResult(
                "Reason must contain at least 12 non-whitespace characters.",
                [nameof(Reason)]);
        }

        if (ExpiresAt is { } expiresAt && expiresAt <= DateTimeOffset.UtcNow)
        {
            yield return new ValidationResult(
                "Expiry must be a future date.",
                [nameof(ExpiresAt)]);
        }
    }
}