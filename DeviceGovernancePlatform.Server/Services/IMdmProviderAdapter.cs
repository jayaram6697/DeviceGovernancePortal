using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public interface IMdmProviderAdapter
{
    Task<MdmProviderSyncResult> SyncAsync(
        string providerId,
        IReadOnlyList<MdmSyncDevice> currentDevices,
        bool simulateFailure,
        CancellationToken cancellationToken);
}

public sealed record MdmSyncDevice(Guid Id, string DisplayId, string DeviceName, string OwnerEmail);

public sealed record MdmProviderSyncResult(bool Succeeded, IReadOnlyList<Guid> DeviceIds, string ErrorMessage);
