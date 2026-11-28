using DeviceGovernancePlatform.Server.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DeviceGovernancePlatform.Server.Controllers;

/// <summary>Provides an anonymous health check for the portal and its database.</summary>
[ApiController]
[Route("health")]
public sealed class HealthController(DataContext dataContext) : ControllerBase
{
    /// <summary>Returns healthy only when the configured database is reachable.</summary>
    [AllowAnonymous]
    [HttpGet]
    [ProducesResponseType<HealthStatusResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<HealthStatusResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<HealthStatusResponse>> Get(CancellationToken cancellationToken)
    {
        var isDatabaseAvailable = await dataContext.Database.CanConnectAsync(cancellationToken);
        return isDatabaseAvailable
            ? Ok(new HealthStatusResponse("healthy"))
            : StatusCode(StatusCodes.Status503ServiceUnavailable, new HealthStatusResponse("unhealthy"));
    }
}

/// <summary>Reports the application health state.</summary>
public sealed record HealthStatusResponse(string Status);
