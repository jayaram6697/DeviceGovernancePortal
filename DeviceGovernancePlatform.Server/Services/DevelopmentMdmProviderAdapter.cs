using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class DevelopmentMdmProviderAdapter : IMdmProviderAdapter
{
    public async Task<MdmProviderSyncResult> SyncAsync(
        string providerId,
        IReadOnlyList<MdmSyncDevice> currentDevices,
        bool simulateFailure,
        CancellationToken cancellationToken)
    {
        await Task.Delay(TimeSpan.FromMilliseconds(850), cancellationToken);
        if (simulateFailure)
        {
            return new MdmProviderSyncResult(
                false,
                [],
                "The test provider could not be reached. Try the sync again.");
        }

        return new MdmProviderSyncResult(true, currentDevices.Select(device => device.Id).ToArray(), "");
    }
}
