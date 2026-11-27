using System.Security.Claims;
using System.Text.Json;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class PortalSettingsService(DataContext dataContext) : IPortalSettingsService
{
    private static readonly Guid DevelopmentActorId =
        Guid.Parse("00000000-0000-4000-8000-000000000099");

    private static readonly AccessBlockedReasonResponse[] DefaultReasons =
    [
        new("PERSON_NOT_ACTIVE", "This person is not signed in with an active work account."),
        new("PERSON_NOT_IN_WORKSPACE", "This person does not belong to this workspace."),
        new("APPLICATION_NOT_REGISTERED", "This work app is not registered."),
        new("APPLICATION_DISABLED", "This work app is turned off."),
        new("APPLICATION_WORKSPACE_NOT_ALLOWED", "This work app is not turned on for this workspace."),
        new("DEVICE_NOT_REGISTERED", "This device is not registered."),
        new("DEVICE_NOT_APPROVED", "This device is waiting for approval."),
        new("DEVICE_NON_COMPLIANT", "This device does not meet the security rules."),
        new("DEVICE_DATA_STALE", "This device's security information needs to be updated."),
        new("DEVICE_SESSION_INVALID", "The work app session has expired or ended."),
        new("APP_ACTION_NOT_ALLOWED", "This work app does not allow the requested action.")
    ];

    public async Task<PortalSettingsRecord> GetRecordAsync(
        Guid tenantId,
        Guid workspaceId,
        CancellationToken cancellationToken)
    {
        var settings = await dataContext.PortalSettings.SingleOrDefaultAsync(
            item => item.TenantId == tenantId && item.WorkspaceId == workspaceId,
            cancellationToken);
        if (settings is not null) return settings;

        settings = new PortalSettingsRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            TimeZoneId = "UTC",
            RequireSecondApprovalForWipe = false,
            FreshnessWindowMinutes = 60,
            SessionLengthHours = 8,
            BlockedReasonsJson = JsonSerializer.Serialize(DefaultReasons),
            UpdatedAt = DateTimeOffset.UtcNow
        };
        dataContext.PortalSettings.Add(settings);
        await dataContext.SaveChangesAsync(cancellationToken);
        return settings;
    }

    public async Task<PortalSettingsResponse> GetAsync(
        Guid tenantId,
        Guid workspaceId,
        bool canEdit,
        CancellationToken cancellationToken)
    {
        var settings = await GetRecordAsync(tenantId, workspaceId, cancellationToken);
        return Map(settings, canEdit);
    }

    public async Task<PortalSettingsResponse> UpdateAsync(
        Guid tenantId,
        Guid workspaceId,
        UpdatePortalSettingsRequest request,
        ClaimsPrincipal actor,
        bool canEdit,
        CancellationToken cancellationToken)
    {
        if (!canEdit) throw new UnauthorizedAccessException("You do not have permission to change these settings.");
        if (request.FreshnessWindowMinutes is < 5 or > 240)
            throw new ArgumentOutOfRangeException(nameof(request), "Choose a device data window from 5 to 240 minutes.");
        if (request.SessionLengthHours is < 1 or > 24)
            throw new ArgumentOutOfRangeException(nameof(request), "Choose a session length from 1 to 24 hours.");
        if (string.IsNullOrWhiteSpace(request.TimeZoneId))
            throw new ArgumentException("Choose a supported time zone.", nameof(request));
        try
        {
            _ = TimeZoneInfo.FindSystemTimeZoneById(request.TimeZoneId);
        }
        catch (TimeZoneNotFoundException)
        {
            throw new ArgumentException("Choose a supported time zone.", nameof(request));
        }
        catch (InvalidTimeZoneException)
        {
            throw new ArgumentException("Choose a supported time zone.", nameof(request));
        }
        if (request.BlockedReasons is null
            || request.BlockedReasons.Count != DefaultReasons.Length
            || request.BlockedReasons.Any(reason => string.IsNullOrWhiteSpace(reason.Message)
                || reason.Message.Trim().Length > 240)
            || !request.BlockedReasons.Select(reason => reason.Code).ToHashSet(StringComparer.Ordinal)
                .SetEquals(DefaultReasons.Select(reason => reason.Code)))
        {
            throw new ArgumentException("Enter a short message for each access rule.", nameof(request));
        }

        var settings = await GetRecordAsync(tenantId, workspaceId, cancellationToken);
        settings.TimeZoneId = request.TimeZoneId;
        settings.RequireSecondApprovalForWipe = request.RequireSecondApprovalForWipe;
        settings.FreshnessWindowMinutes = request.FreshnessWindowMinutes;
        settings.SessionLengthHours = request.SessionLengthHours;
        settings.BlockedReasonsJson = JsonSerializer.Serialize(request.BlockedReasons
            .Select(reason => new AccessBlockedReasonResponse(reason.Code, reason.Message.Trim())).ToArray());
        settings.UpdatedAt = DateTimeOffset.UtcNow;

        var actorId = Guid.TryParse(actor.FindFirstValue(ClaimTypes.NameIdentifier), out var parsedActorId)
            ? parsedActorId
            : DevelopmentActorId;
        var actorName = actor.Identity?.IsAuthenticated == true
            ? actor.Identity.Name ?? "Authenticated portal user"
            : "Customer IT Admin";
        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            WorkspaceId = workspaceId,
            CorrelationId = Guid.NewGuid(),
            OccurredAt = settings.UpdatedAt,
            ActorUserId = actorId,
            ActorDisplayName = actorName,
            ActorRole = actor.IsInRole("IntegrationAdmin") ? "Integration Admin" : "Customer Admin",
            Action = "Portal settings updated",
            TargetType = "Portal settings",
            TargetId = settings.Id,
            TargetDisplayName = "Workspace settings",
            Outcome = "Success",
            Reason = "Updated timezone, access rules, and command approval settings."
        });
        await dataContext.SaveChangesAsync(cancellationToken);
        return Map(settings, canEdit);
    }

    private static PortalSettingsResponse Map(PortalSettingsRecord settings, bool canEdit)
    {
        var reasons = JsonSerializer.Deserialize<AccessBlockedReasonResponse[]>(settings.BlockedReasonsJson)
            ?? DefaultReasons;
        return new PortalSettingsResponse(
            settings.TimeZoneId,
            settings.RequireSecondApprovalForWipe,
            settings.FreshnessWindowMinutes,
            settings.SessionLengthHours,
            canEdit,
            reasons,
            settings.UpdatedAt);
    }
}
