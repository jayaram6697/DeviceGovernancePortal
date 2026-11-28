using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using DeviceGovernancePlatform.Server.Data;
using DeviceGovernancePlatform.Server.Models;
using DeviceGovernancePlatform.Server.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Controllers;

[ApiController]
[Route("api/v1/auth")]
public sealed class PortalAuthController(DataContext dataContext, IHostEnvironment environment) : ControllerBase
{
    private static readonly Guid AcmeTenantId =
        Guid.Parse("11111111-1111-4111-8111-111111111111");
    private static readonly Guid[] AcmeWorkspaceIds =
    [
        Guid.Parse("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
        Guid.Parse("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
        Guid.Parse("cccccccc-cccc-4ccc-8ccc-cccccccccccc")
    ];
    private readonly PasswordHasher<PortalUserRecord> passwordHasher = new();

    [AllowAnonymous]
    [HttpGet("bootstrap-status")]
    [ProducesResponseType<BootstrapStatusResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<BootstrapStatusResponse>> GetBootstrapStatus(
        CancellationToken cancellationToken) =>
        Ok(new BootstrapStatusResponse(!await dataContext.PortalUsers.AnyAsync(cancellationToken)));

    /// <summary>Starts the seeded sample session for the local development UI.</summary>
    [AllowAnonymous]
    [HttpPost("sample-session")]
    [ProducesResponseType<PortalUserResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<PortalUserResponse>> StartSampleSession(
        CancellationToken cancellationToken)
    {
        if (!environment.IsDevelopment()) return NotFound();

        var user = await dataContext.PortalUsers.SingleOrDefaultAsync(
            item => item.TenantId == AcmeTenantId
                && item.Email == "alex.mercer@acme.io"
                && item.IsEnabled,
            cancellationToken);
        if (user is null) return StatusCode(StatusCodes.Status503ServiceUnavailable);

        await SignInAsync(user);
        return Ok(Map(user));
    }

    [AllowAnonymous]
    [HttpPost("bootstrap")]
    [ProducesResponseType<PortalUserResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PortalUserResponse>> Bootstrap(
        [FromBody] BootstrapAdminRequest request,
        CancellationToken cancellationToken)
    {
        if (!environment.IsDevelopment()) return NotFound();

        if (!ValidCredentials(request.DisplayName, request.Email, request.Password))
            return BadRequest(new { message = "Enter your name, a valid email address, and a password of at least 12 characters." });

        await using var transaction = await dataContext.Database.BeginTransactionAsync(cancellationToken);
        if (await dataContext.PortalUsers.AnyAsync(cancellationToken))
            return Conflict(new { message = "An administrator account has already been set up." });

        var user = new PortalUserRecord
        {
            Id = Guid.NewGuid(),
            TenantId = AcmeTenantId,
            DisplayName = request.DisplayName.Trim(),
            Email = request.Email.Trim().ToLowerInvariant(),
            PasswordHash = "",
            Role = "SystemAdmin",
            WorkspaceIdsJson = JsonSerializer.Serialize(AcmeWorkspaceIds),
            IsEnabled = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        dataContext.PortalUsers.Add(user);
        await dataContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        await SignInAsync(user);
        return Created("/api/v1/auth/me", Map(user));
    }

    [AllowAnonymous]
    [HttpPost("login")]
    [ProducesResponseType<PortalUserResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PortalUserResponse>> Login(
        [FromBody] PortalLoginRequest request,
        CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await dataContext.PortalUsers.SingleOrDefaultAsync(
            item => item.Email == email && item.IsEnabled,
            cancellationToken);
        if (user is null
            || passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password)
                == PasswordVerificationResult.Failed)
        {
            return Unauthorized(new { message = "Email or password is incorrect." });
        }

        await SignInAsync(user);
        return Ok(Map(user));
    }

    [HttpGet("me")]
    [ProducesResponseType<PortalUserResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PortalUserResponse>> Me(CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
            return Unauthorized();
        var user = await dataContext.PortalUsers.AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == userId && item.IsEnabled, cancellationToken);
        if (user is null) return Unauthorized();
        return Ok(Map(user));
    }

    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync("PortalCookie");
        return NoContent();
    }

    private async Task SignInAsync(PortalUserRecord user)
    {
        var workspaceIds = JsonSerializer.Deserialize<Guid[]>(user.WorkspaceIdsJson) ?? [];
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.DisplayName),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Role, user.Role),
            new("tenant_id", user.TenantId.ToString())
        };
        claims.AddRange(workspaceIds.Select(id => new Claim("workspace_id", id.ToString())));
        await HttpContext.SignInAsync(
            "PortalCookie",
            new ClaimsPrincipal(new ClaimsIdentity(claims, "PortalCookie")));
    }

    private static bool ValidCredentials(string displayName, string email, string password) =>
        !string.IsNullOrWhiteSpace(displayName)
        && displayName.Trim().Length <= 120
        && System.Net.Mail.MailAddress.TryCreate(email, out _)
        && email.Length <= 254
        && password.Length >= 12
        && password.Length <= 256;

    private static PortalUserResponse Map(PortalUserRecord user) =>
        new(user.Id, user.TenantId, user.DisplayName, user.Email, user.Role,
            JsonSerializer.Deserialize<Guid[]>(user.WorkspaceIdsJson) ?? [], user.IsEnabled);
}
