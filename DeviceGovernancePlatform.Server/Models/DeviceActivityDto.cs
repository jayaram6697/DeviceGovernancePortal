namespace DeviceGovernancePlatform.Server.Models;

/// <summary>One friendly event in a device's activity history.</summary>
public sealed record DeviceActivityEventDto(
    string Id,
    string Type,
    string Name,
    string Description,
    DateTimeOffset OccurredAt,
    string Source,
    string Details);

/// <summary>A page of device activity events and the device's activity classification.</summary>
public sealed record DeviceActivityResponse(
    string ActivityClassification,
    IReadOnlyList<DeviceActivityEventDto> Events,
    int TotalCount,
    bool HasMore);
