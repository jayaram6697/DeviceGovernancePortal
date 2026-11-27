using System.Security.Claims;
using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IRemoteCommandProviderAdapter
{
    bool Supports(DeviceMasterRecord device, string command);

    Task<string> SendAsync(
        DeviceMasterRecord device,
        string command,
        CancellationToken cancellationToken);
}

public interface IRemoteCommandQueue
{
    void Enqueue(Guid commandId);
}

public interface IRemoteCommandService
{
    Task<IReadOnlyList<RemoteCommandResponse>> GetHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        string? status,
        DateTimeOffset? from,
        DateTimeOffset? to,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<RemoteCommandResponse>> GetDeviceHistoryAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid deviceId,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task<RemoteCommandResponse?> GetAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid commandId,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task<RemoteCommandResponse?> RequestAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid deviceId,
        CreateRemoteCommandRequest request,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task<RemoteCommandResponse?> ApproveAsync(
        Guid tenantId,
        Guid workspaceId,
        Guid commandId,
        ApproveRemoteCommandRequest request,
        ClaimsPrincipal actor,
        CancellationToken cancellationToken);

    Task ProcessAsync(Guid commandId, CancellationToken cancellationToken);

    Task FailAsync(Guid commandId, string reason, CancellationToken cancellationToken);
}

