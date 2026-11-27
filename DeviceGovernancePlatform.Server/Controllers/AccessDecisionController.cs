using System.Security.Claims;
using System.Text.Json;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/access")]
public sealed class AccessDecisionController(
    DataContext dataContext,
    IPortalSettingsService settingsService,
    MdmIntegrationPermissionService permissionService) : ControllerBase
{
    /// <summary>Returns the current read-only access rules and their plain-language messages.</summary>
    [HttpGet("policy")]
    [ProducesResponseType<AccessPolicyResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AccessPolicyResponse>> GetPolicy(
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (tenantId == Guid.Empty || workspaceId == Guid.Empty)
            return BadRequest(new { message = "Choose a company and workspace." });
        var settings = await settingsService.GetAsync(
            tenantId, workspaceId, permissionService.CanManageOrUseDevelopmentSimulator(User), cancellationToken);
        return Ok(new AccessPolicyResponse(
            settings.FreshnessWindowMinutes,
            settings.SessionLengthHours,
            settings.CanEdit,
            settings.BlockedReasons));
    }

    [HttpPut("policy")]
    [ProducesResponseType<AccessPolicyResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<AccessPolicyResponse>> UpdatePolicy(
        [FromBody] UpdateAccessPolicyRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid tenantId,
        [FromHeader(Name = "X-Workspace-Id")] Guid workspaceId,
        CancellationToken cancellationToken)
    {
        if (tenantId == Guid.Empty || workspaceId == Guid.Empty)
            return BadRequest(new { message = "Choose a company and workspace." });
        if (!permissionService.CanManageOrUseDevelopmentSimulator(User)) return Forbid();
        try
        {
            var current = await settingsService.GetRecordAsync(tenantId, workspaceId, cancellationToken);
            var settings = await settingsService.UpdateAsync(
                tenantId,
                workspaceId,
                new UpdatePortalSettingsRequest(
                    current.TimeZoneId,
                    current.RequireSecondApprovalForWipe,
                    request.FreshnessWindowMinutes,
                    request.SessionLengthHours,
                    request.BlockedReasons),
                User,
                canEdit: true,
                cancellationToken);
            return Ok(new AccessPolicyResponse(
                settings.FreshnessWindowMinutes,
                settings.SessionLengthHours,
                settings.CanEdit,
                settings.BlockedReasons));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    /// <summary>Checks every access requirement and records the result for auditing.</summary>
    [HttpPost("evaluate")]
    [ProducesResponseType<AccessEvaluationResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<AccessEvaluationResponse>> Evaluate(
        AccessEvaluationRequest request,
        CancellationToken cancellationToken)
    {
        if (request.DeviceId == Guid.Empty
            || request.TenantId == Guid.Empty
            || request.WorkspaceId == Guid.Empty
            || request.UserId == Guid.Empty
            || string.IsNullOrWhiteSpace(request.RequestedAppId)
            || string.IsNullOrWhiteSpace(request.RequestedAction)
            || string.IsNullOrWhiteSpace(request.ActorDisplayName))
        {
            return BadRequest(new { message = "Choose a device and a work app to check access." });
        }

        var settings = await settingsService.GetRecordAsync(
            request.TenantId, request.WorkspaceId, cancellationToken);
        var reasonMessages = System.Text.Json.JsonSerializer.Deserialize<AccessBlockedReasonResponse[]>(
            settings.BlockedReasonsJson)?.ToDictionary(reason => reason.Code, reason => reason.Message)
            ?? new Dictionary<string, string>();
        var now = DateTimeOffset.UtcNow;
        var sessionWindow = TimeSpan.FromHours(settings.SessionLengthHours);
        var device = await dataContext.DeviceMasterRecords
            .AsNoTracking()
            .SingleOrDefaultAsync(record =>
                record.Id == request.DeviceId
                && record.TenantId == request.TenantId,
                cancellationToken);
        var application = await dataContext.WorkApplications
            .AsNoTracking()
            .SingleOrDefaultAsync(record =>
                record.TenantId == request.TenantId
                && record.AppId == request.RequestedAppId.Trim(),
                cancellationToken);

        var identityMatchesDeviceOwner = device is not null
            && device.OwnerUserId == request.UserId
            && !string.IsNullOrWhiteSpace(device.OwnerEmail);
        var lastAuthenticationAt = device?.LastUsedSignals.LastPwaAuthenticationAt;
        var lastLogoutAt = device?.LastUsedSignals.LastExplicitLogoutAt;
        var personIsActive = identityMatchesDeviceOwner
            && lastAuthenticationAt is { } authenticatedAt
            && authenticatedAt <= now
            && now - authenticatedAt < sessionWindow
            && (lastLogoutAt is not { } logoutAt || authenticatedAt > logoutAt);
        var personBelongsToWorkspace = identityMatchesDeviceOwner
            && device!.WorkspaceId == request.WorkspaceId;
        var allowedWorkspaceIds = application?.AllowedWorkspaceIds.Split(
            ';',
            StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            ?? [];
        var appEnabledForWorkspace = application is not null
            && application.IsEnabled
            && allowedWorkspaceIds.Contains(request.WorkspaceId.ToString(), StringComparer.OrdinalIgnoreCase);
        var latestMdmSyncAt = device?.LastUsedSignals.LastMdmCloudSyncAt;
        var deviceDataIsRecent = latestMdmSyncAt is { } syncedAt
            && syncedAt <= now
            && now - syncedAt <= TimeSpan.FromMinutes(settings.FreshnessWindowMinutes);
        var deviceMeetsSecurityRules = device?.ComplianceState == DeviceComplianceState.Compliant;
        var sessionStartedAt = device?.LastUsedSignals.LastSessionStartAt;
        var deviceSessionIsValid = device is not null
            && device.LifecycleState == DeviceLifecycleState.Active
            && sessionStartedAt is { } startedAt
            && startedAt <= now
            && now - startedAt < sessionWindow
            && (lastLogoutAt is not { } sessionLogoutAt || sessionLogoutAt < startedAt);
        var allowedActions = application is null
            ? []
            : JsonSerializer.Deserialize<string[]>(application.ApiScopes) ?? [];
        var appActionIsAllowed = allowedActions.Contains(request.RequestedAction, StringComparer.OrdinalIgnoreCase);

        var checks = new[]
        {
            new AccessEvaluationCheckResponse(
                "PERSON_SIGNED_IN",
                personIsActive,
                personIsActive ? null : "PERSON_NOT_ACTIVE"),
            new AccessEvaluationCheckResponse(
                "PERSON_WORKSPACE",
                personBelongsToWorkspace,
                personBelongsToWorkspace ? null : "PERSON_NOT_IN_WORKSPACE"),
            new AccessEvaluationCheckResponse(
                "APP_ENABLED_FOR_WORKSPACE",
                appEnabledForWorkspace,
                appEnabledForWorkspace
                    ? null
                    : application is null
                        ? "APPLICATION_NOT_REGISTERED"
                        : !application.IsEnabled
                            ? "APPLICATION_DISABLED"
                            : "APPLICATION_WORKSPACE_NOT_ALLOWED"),
            new AccessEvaluationCheckResponse(
                "DEVICE_REGISTERED",
                device is not null,
                device is not null ? null : "DEVICE_NOT_REGISTERED"),
            new AccessEvaluationCheckResponse(
                "DEVICE_APPROVED",
                device?.ApprovalState == DeviceApprovalState.Approved,
                device?.ApprovalState == DeviceApprovalState.Approved ? null : "DEVICE_NOT_APPROVED"),
            new AccessEvaluationCheckResponse(
                "DEVICE_COMPLIANT_AND_FRESH",
                deviceMeetsSecurityRules && deviceDataIsRecent,
                device is null
                    ? "DEVICE_NOT_REGISTERED"
                    : !deviceMeetsSecurityRules
                    ? "DEVICE_NON_COMPLIANT"
                    : deviceDataIsRecent
                        ? null
                        : "DEVICE_DATA_STALE"),
            new AccessEvaluationCheckResponse(
                "DEVICE_SESSION_VALID",
                deviceSessionIsValid,
                deviceSessionIsValid ? null : "DEVICE_SESSION_INVALID"),
            new AccessEvaluationCheckResponse(
                "APP_ACTION_ALLOWED",
                appActionIsAllowed,
                appActionIsAllowed ? null : "APP_ACTION_NOT_ALLOWED")
        };
        var allowed = checks.All(check => check.Passed);
        var reasonCode = allowed
            ? "ACCESS_ALLOWED"
            : checks.First(check => !check.Passed).ReasonCode!;
        var reasonMessage = allowed
            ? "All access checks passed."
            : reasonMessages.GetValueOrDefault(reasonCode, "Access is blocked by a workspace rule.");
        var correlationId = Guid.NewGuid();
        var response = new AccessEvaluationResponse
        {
            Decision = allowed ? "ALLOW" : "DENY",
            ReasonCode = reasonCode,
            ReasonMessage = reasonMessage,
            CorrelationId = correlationId,
            EvaluatedAt = now,
            Checks = checks
        };

        var authenticated = User.Identity?.IsAuthenticated == true;
        var actorDisplayName = authenticated
            ? User.Identity?.Name ?? "Authenticated portal user"
            : request.ActorDisplayName.Trim();
        var actorUserId = Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var parsedActorId)
            ? parsedActorId
            : Guid.Empty;

        dataContext.AuditRecords.Add(new AuditRecord
        {
            Id = Guid.NewGuid(),
            TenantId = request.TenantId,
            WorkspaceId = request.WorkspaceId,
            CorrelationId = correlationId,
            OccurredAt = now,
            ActorUserId = actorUserId,
            ActorDisplayName = actorDisplayName,
            ActorRole = authenticated ? "Portal operator" : "Portal operator (unverified)",
            Action = allowed ? "PWA access allowed" : "PWA access blocked",
            TargetType = "Device and work app",
            TargetId = request.DeviceId,
            TargetDisplayName = $"{device?.DisplayId ?? "Unregistered device"} · {application?.Name ?? request.RequestedAppId.Trim()}",
            Outcome = allowed ? "Success" : "Denied",
            Reason = $"{reasonCode}: {reasonMessage}"
        });
        await dataContext.SaveChangesAsync(cancellationToken);

        return Ok(response);
    }
}
