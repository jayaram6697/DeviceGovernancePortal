using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class DevelopmentRemoteCommandProviderAdapter : IRemoteCommandProviderAdapter
{
    public bool Supports(DeviceMasterRecord device, string command)
    {
        var isApple = device.MdmProvider == "Apple MDM"
            && device.OperatingSystem is "iOS" or "iPadOS" or "macOS";
        var isAndroid = device.MdmProvider == "Android Enterprise"
            && device.OperatingSystem == "Android";
        var isIntune = device.MdmProvider == "Intune";
        if (!isApple && !isAndroid && !isIntune) return false;

        if (command == "SYNC") return true;
        if (command == "LOCK") return true;
        if (command is not ("RETIRE" or "WIPE")) return false;
        if (device.Ownership != "Corporate") return false;

        return isIntune
            ? device.EnrollmentSource.Contains("enrollment", StringComparison.OrdinalIgnoreCase)
            : isApple
                ? device.EnrollmentSource.Contains("automated", StringComparison.OrdinalIgnoreCase)
                : device.EnrollmentSource.Contains("Android Enterprise", StringComparison.OrdinalIgnoreCase);
    }

    public Task<string> SendAsync(
        DeviceMasterRecord device,
        string command,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        return Task.FromResult($"{device.MdmProvider.Replace(" ", "").ToLowerInvariant()}-{Guid.NewGuid():N}");
    }
}
