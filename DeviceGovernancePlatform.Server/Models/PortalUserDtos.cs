namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Whether the portal needs its first administrator account.</summary>
public sealed record BootstrapStatusResponse(bool NeedsFirstAdmin);

/// <summary>Credentials and profile details for initial administrator setup.</summary>
public sealed record BootstrapAdminRequest(string DisplayName, string Email, string Password);

/// <summary>Credentials used to sign in to the portal.</summary>
public sealed record PortalLoginRequest(string Email, string Password);

/// <summary>Signed-in user profile and access scope.</summary>
public sealed record PortalUserResponse(
    Guid Id,
    Guid TenantId,
    string DisplayName,
    string Email,
    string Role,
    IReadOnlyList<Guid> WorkspaceIds,
    bool IsEnabled);

/// <summary>Details for creating a portal user.</summary>
public sealed record CreatePortalUserRequest(
    string DisplayName,
    string Email,
    string Password,
    string Role,
    IReadOnlyList<Guid> WorkspaceIds);

/// <summary>Details for updating a portal user's access.</summary>
public sealed record UpdatePortalUserRequest(
    string DisplayName,
    string Role,
    IReadOnlyList<Guid> WorkspaceIds,
    bool IsEnabled);
