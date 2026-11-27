namespace DeviceGovernancePlatform.Server.Models;

/// <summary>Workspace and device totals available to the selected tenant.</summary>
public sealed record WorkspaceListResponse(
    IReadOnlyList<WorkspaceSummaryResponse> Workspaces,
    bool CanManage);

/// <summary>Workspace summary with live counts from the selected tenant.</summary>
public sealed record WorkspaceSummaryResponse(
    Guid Id,
    string Name,
    string Description,
    bool IsEnabled,
    int DeviceCount,
    int PeopleCount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

/// <summary>Details for creating a workspace.</summary>
public sealed record CreateWorkspaceRequest(string Name, string Description);

/// <summary>Details for updating a workspace.</summary>
public sealed record UpdateWorkspaceRequest(string Name, string Description, bool IsEnabled);
