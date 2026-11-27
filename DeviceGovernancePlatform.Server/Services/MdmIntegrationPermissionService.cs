using System.Security.Claims;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class MdmIntegrationPermissionService(
    IHostEnvironment environment,
    IConfiguration configuration)
{
    public bool CanManage(ClaimsPrincipal actor) =>
        actor.Identity?.IsAuthenticated == true
        && (actor.IsInRole("SystemAdmin")
            || actor.IsInRole("WorkspaceAdmin")
            || actor.IsInRole("IntegrationAdmin")
            || actor.Claims.Any(claim =>
                (claim.Type == "permission" || claim.Type == "permissions")
                && claim.Value.Split(' ', StringSplitOptions.RemoveEmptyEntries)
                    .Contains("mdm.integrations.manage", StringComparer.Ordinal)));

    public bool CanManageOrUseDevelopmentSimulator(ClaimsPrincipal actor) =>
        CanManage(actor)
        || (actor.Identity?.IsAuthenticated != true
            && environment.IsDevelopment()
            && configuration.GetValue<bool>("MdmIntegrations:EnableDevelopmentOperator"));
}
