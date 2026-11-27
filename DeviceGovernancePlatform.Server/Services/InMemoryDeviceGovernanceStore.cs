using DeviceGovernancePlatform.Server.Models;

namespace DeviceGovernancePlatform.Server.Services;

public sealed class InMemoryDeviceGovernanceStore : IDeviceGovernanceStore
{
    public static readonly Guid AcmeTenantId = Guid.Parse("11111111-1111-4111-8111-111111111111");
    public static readonly Guid NorthwindTenantId = Guid.Parse("22222222-2222-4222-8222-222222222222");
    public static readonly Guid ContosoTenantId = Guid.Parse("33333333-3333-4333-8333-333333333333");
    public static readonly Guid ProductionWorkspaceId = Guid.Parse("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    public static readonly Guid EngineeringWorkspaceId = Guid.Parse("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    public static readonly Guid CorporateWorkspaceId = Guid.Parse("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    public const string CompliancePolicyVersion = "DG-2026.11";
    public static readonly DateTimeOffset CompliancePolicyLastChangedAt =
        new(2026, 11, 25, 16, 0, 0, TimeSpan.Zero);

    private static readonly Guid DemoActorId = Guid.Parse("99999999-9999-4999-8999-999999999999");
    private readonly object _gate = new();
    private readonly List<DeviceMasterRecord> _devices = SeedDevices();
    private readonly List<AuditRecord> _auditRecords = SeedAuditRecords();

    public IReadOnlyList<DeviceMasterRecord> GetDevices(Guid tenantId, Guid workspaceId)
    {
        lock (_gate)
        {
            return _devices
                .Where(device => device.TenantId == tenantId && device.WorkspaceId == workspaceId)
                .OrderBy(device => device.DisplayId)
                .ToArray();
        }
    }

    public DeviceMasterRecord? GetDevice(Guid tenantId, Guid workspaceId, Guid deviceId)
    {
        lock (_gate)
        {
            return _devices.FirstOrDefault(device =>
                device.Id == deviceId && device.TenantId == tenantId && device.WorkspaceId == workspaceId);
        }
    }

    public IReadOnlyList<AuditRecord> GetAuditRecords(Guid tenantId, Guid workspaceId)
    {
        lock (_gate)
        {
            return _auditRecords
                .Where(record => record.TenantId == tenantId && record.WorkspaceId == workspaceId)
                .OrderByDescending(record => record.OccurredAt)
                .ToArray();
        }
    }

    public DeviceDecisionResult Decide(
        Guid tenantId,
        Guid workspaceId,
        Guid deviceId,
        DeviceApprovalState decision,
        string reason,
        out DeviceMasterRecord? updatedDevice)
    {
        lock (_gate)
        {
            var index = _devices.FindIndex(device =>
                device.Id == deviceId && device.TenantId == tenantId && device.WorkspaceId == workspaceId);
            if (index < 0)
            {
                updatedDevice = null;
                return DeviceDecisionResult.NotFound;
            }

            var existing = _devices[index];
            if (existing.ApprovalState != DeviceApprovalState.Pending)
            {
                updatedDevice = null;
                return DeviceDecisionResult.NotPending;
            }

            var now = DateTimeOffset.UtcNow;
            updatedDevice = existing with { ApprovalState = decision, UpdatedAt = now };
            _devices[index] = updatedDevice;
            _auditRecords.Add(new AuditRecord
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                WorkspaceId = workspaceId,
                CorrelationId = Guid.NewGuid(),
                OccurredAt = now,
                ActorUserId = DemoActorId,
                ActorDisplayName = "Mina Patel",
                ActorRole = "Customer Admin",
                Action = decision == DeviceApprovalState.Approved ? "Device approved" : "Device rejected",
                TargetType = "Device",
                TargetId = updatedDevice.Id,
                TargetDisplayName = $"{updatedDevice.DisplayId} · {updatedDevice.DeviceName}",
                Outcome = "Success",
                Reason = reason.Trim()
            });

            return DeviceDecisionResult.Updated;
        }
    }

    private static List<DeviceMasterRecord> SeedDevices()
    {
        var now = DateTimeOffset.UtcNow;
        return
        [
            CreateDevice("00000000-0000-4000-8000-000000000001", "DV-20481", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "MacBook Pro 14", "Laptop", "Avery Morgan", "avery.morgan@acme.io", "INT-8F2A-119C", "C02•••7Q6L", "macOS", "15.1.1", DeviceApprovalState.Pending, DeviceComplianceState.Compliant, now, 18),
            CreateDevice("00000000-0000-4000-8000-000000000002", "DV-20479", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "iPhone 15 Pro", "Phone", "Jordan Rivera", "jordan.rivera@acme.io", "INT-7A31-56D0", "F2L•••9P3M", "iOS", "18.1", DeviceApprovalState.Pending, DeviceComplianceState.NonCompliant, now, 22),
            CreateDevice("00000000-0000-4000-8000-000000000003", "DV-20468", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "iPad Air", "Tablet", "Taylor Brooks", "taylor.brooks@acme.io", "INT-2B60-AD81", "G6T•••8W1K", "iPadOS", "18.1", DeviceApprovalState.Pending, DeviceComplianceState.Compliant, now, 68),
            CreateDevice("00000000-0000-4000-8000-000000000008", "DV-20482", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "Surface Pro 10", "Tablet", "Casey Nguyen", "casey.nguyen@acme.io", "INT-1A71-330B", "PF7•••1NC2", "Windows", "11 24H2", DeviceApprovalState.Approved, DeviceComplianceState.Compliant, now, 24, activityOffsetDays: 2, applicationName: "GateLogiq Workspace"),
            CreateDevice("00000000-0000-4000-8000-000000000009", "DV-20483", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "Dell Latitude 5450", "Laptop", "Jamie Torres", "jamie.torres@acme.io", "INT-3B18-892C", "7KP•••4TQ8", "Windows", "11 24H2", DeviceApprovalState.Approved, DeviceComplianceState.NonCompliant, now, 118, activityOffsetDays: 12, applicationName: "GateLogiq Support"),
            CreateDevice("00000000-0000-4000-8000-000000000010", "DV-20484", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "Pixel 9 Pro", "Phone", "Robin Shah", "robin.shah@acme.io", "INT-6E20-410D", "3JY•••8BA1", "Android", "15", DeviceApprovalState.Approved, DeviceComplianceState.Compliant, now, 29, activityOffsetDays: 1, applicationName: "GateLogiq Analytics", lifecycleState: DeviceLifecycleState.Suspended),
            CreateDevice("00000000-0000-4000-8000-000000000011", "DV-20485", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "MacBook Air M3", "Laptop", "Alex Kim", "alex.kim@acme.io", "INT-9F40-268C", "C02•••2J8P", "macOS", "15.1.1", DeviceApprovalState.Revoked, DeviceComplianceState.Compliant, now, 34, activityOffsetDays: 40, applicationName: "GateLogiq Workspace"),
            CreateDevice("00000000-0000-4000-8000-000000000012", "DV-20486", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "iPad mini", "Tablet", "Drew Foster", "drew.foster@acme.io", "INT-2D11-97F0", "G8M•••5KV2", "iPadOS", "18.1", DeviceApprovalState.Approved, DeviceComplianceState.Compliant, now, 42, activityOffsetDays: 21, applicationName: "GateLogiq Support"),
            CreateDevice("00000000-0000-4000-8000-000000000013", "DV-20487", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "HP EliteBook 840", "Laptop", "Morgan Bell", "morgan.bell@acme.io", "INT-4C70-33B5", "5CD•••9LK4", "Windows", "11 24H2", DeviceApprovalState.Approved, DeviceComplianceState.Compliant, now, 38, activityOffsetDays: null, applicationName: "GateLogiq Workspace"),
            CreateDevice("00000000-0000-4000-8000-000000000014", "DV-20488", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "Surface Go 4", "Tablet", "Rene Diaz", "rene.diaz@acme.io", "INT-5F40-775A", "0QW•••2XJ7", "Windows", "11 24H2", DeviceApprovalState.Approved, DeviceComplianceState.Stale, now, 140, activityOffsetDays: null, hasActivityTelemetry: false, hasMdmSync: false),
            CreateDevice("00000000-0000-4000-8000-000000000015", "DV-20489", AcmeTenantId, "Acme Corporation", ProductionWorkspaceId, "Production", "Chromebook Plus", "Laptop", "Skylar James", "skylar.james@acme.io", "INT-8D22-4A01", "5CB•••8TR6", "ChromeOS", "126.0", DeviceApprovalState.Approved, DeviceComplianceState.Compliant, now, 145, activityOffsetDays: 45, applicationName: "GateLogiq Analytics", lifecycleState: DeviceLifecycleState.Retired),
            CreateDevice("00000000-0000-4000-8000-000000000004", "DV-20475", AcmeTenantId, "Acme Corporation", CorporateWorkspaceId, "Corporate", "Surface Laptop 6", "Laptop", "Sam Chen", "sam.chen@acme.io", "INT-4C18-220A", "PF4•••2MX9", "Windows", "11 24H2", DeviceApprovalState.Pending, DeviceComplianceState.Stale, now, 83),
            CreateDevice("00000000-0000-4000-8000-000000000005", "DV-20459", AcmeTenantId, "Acme Corporation", EngineeringWorkspaceId, "Engineering", "ThinkPad X1 Carbon", "Laptop", "Riley Patel", "riley.patel@acme.io", "INT-91EF-7B03", "PF5•••0RK4", "Windows", "11 24H2", DeviceApprovalState.Approved, DeviceComplianceState.Compliant, now, 95),
            CreateDevice("00000000-0000-4000-8000-000000000006", "DV-30112", NorthwindTenantId, "Northwind Health", ProductionWorkspaceId, "Production", "Dell Latitude 7450", "Laptop", "Morgan Lee", "morgan.lee@northwind.example", "INT-0AE1-77C1", "8JH•••2F90", "Windows", "11 24H2", DeviceApprovalState.Pending, DeviceComplianceState.Compliant, now, 14),
            CreateDevice("00000000-0000-4000-8000-000000000007", "DV-40107", ContosoTenantId, "Contoso Group", ProductionWorkspaceId, "Production", "iPhone 16", "Phone", "Casey Kim", "casey.kim@contoso.example", "INT-78B4-3C2A", "H8Q•••6Y1C", "iOS", "18.1", DeviceApprovalState.Pending, DeviceComplianceState.Stale, now, 61)
        ];
    }

    private static DeviceMasterRecord CreateDevice(
        string id,
        string displayId,
        Guid tenantId,
        string tenantName,
        Guid workspaceId,
        string workspaceName,
        string deviceName,
        string deviceType,
        string ownerName,
        string ownerEmail,
        string mdmDeviceId,
        string maskedSerial,
        string operatingSystem,
        string operatingSystemVersion,
        DeviceApprovalState approval,
        DeviceComplianceState compliance,
        DateTimeOffset now,
        int signalOffsetMinutes,
        int? activityOffsetDays = 0,
        string applicationName = "GateLogiq Workspace",
        bool hasActivityTelemetry = true,
        bool hasMdmSync = true,
        DeviceLifecycleState lifecycleState = DeviceLifecycleState.Active)
    {
        var enrolledAt = now.AddDays(-(activityOffsetDays.HasValue ? Math.Max(1, activityOffsetDays.Value + 1) : 1));
        DateTimeOffset? activityAt = activityOffsetDays.HasValue
            ? now.AddDays(-activityOffsetDays.Value).AddMinutes(-signalOffsetMinutes)
            : null;
        return new DeviceMasterRecord
        {
            Id = Guid.Parse(id),
            DisplayId = displayId,
            TenantId = tenantId,
            TenantName = tenantName,
            WorkspaceId = workspaceId,
            WorkspaceName = workspaceName,
            Ownership = displayId is "DV-20479" or "DV-20482" or "DV-20486" or "DV-30112"
                ? "Personal"
                : "Corporate",
            DeviceName = deviceName,
            DeviceType = deviceType,
            OwnerUserId = Guid.NewGuid(),
            OwnerDisplayName = ownerName,
            OwnerEmail = ownerEmail,
            MdmProvider = operatingSystem switch
            {
                "iOS" or "iPadOS" or "macOS" => "Apple MDM",
                "Android" => "Android Enterprise",
                _ => "Intune"
            },
            MdmDeviceId = mdmDeviceId,
            EnrollmentSource = operatingSystem switch
            {
                "iOS" or "iPadOS" or "macOS" => "Apple automated enrollment",
                "Android" => "Android Enterprise enrollment",
                _ => "Intune company enrollment"
            },
            FailedSecurityRuleDetails = displayId switch
            {
                "DV-20479" => "The device encryption status could not be confirmed by Apple MDM.",
                "DV-20483" => "BitLocker is turned off.",
                _ when compliance == DeviceComplianceState.NonCompliant => "Device encryption is turned off.",
                _ => string.Empty
            },
            FailedComplianceRuleIds = compliance == DeviceComplianceState.NonCompliant
                ? "device-encryption"
                : string.Empty,
            ComplianceFixSuggestion = displayId switch
            {
                "DV-20479" => "Ask the user to sync the device so its encryption status can be confirmed.",
                "DV-20483" => "Ask the user to turn on BitLocker in Windows Settings.",
                _ when compliance == DeviceComplianceState.NonCompliant => "Ask the user to turn on device encryption in Settings.",
                _ when compliance == DeviceComplianceState.Stale => "Ask the user to connect the device and sync it.",
                _ => string.Empty
            },
            PolicyVersion = CompliancePolicyVersion,
            ApprovalRequestedAt = approval == DeviceApprovalState.Pending
                ? now.AddMinutes(-signalOffsetMinutes)
                : null,
            PossibleDuplicate = displayId == "DV-20468",
            LastObservedIp = $"10.24.{int.Parse(displayId.AsSpan(3, 2))}.{int.Parse(displayId.AsSpan(6)) % 254 + 1}",
            MaskedSerialNumber = maskedSerial,
            OperatingSystem = operatingSystem,
            OperatingSystemVersion = operatingSystemVersion,
            EnrolledAt = enrolledAt,
            ApprovalState = approval,
            ComplianceState = compliance,
            LifecycleState = lifecycleState,
            ComplianceEvaluatedAt = compliance == DeviceComplianceState.Stale ? null : now.AddMinutes(-12),
            LastUsedSignals = new DeviceLastUsedSignals
            {
                LastMdmCloudSyncAt = hasMdmSync ? now.AddMinutes(-signalOffsetMinutes) : null,
                LastMdmCloudSyncSource = "Microsoft Intune",
                LastHardwareDeviceCheckInAt = now.AddMinutes(-(signalOffsetMinutes + 24)),
                LastHardwareDeviceCheckInSource = "Microsoft Intune",
                LastPwaAuthenticationAt = hasActivityTelemetry ? activityAt?.AddMinutes(7) : null,
                LastPwaAuthenticationSource = hasActivityTelemetry ? "Corporate identity provider" : string.Empty,
                LastPwaForegroundActivityAt = hasActivityTelemetry ? activityAt?.AddMinutes(15) : null,
                LastPwaForegroundActivitySource = hasActivityTelemetry ? "PWA heartbeat" : string.Empty,
                LastProtectedApiRequestAt = hasActivityTelemetry ? activityAt?.AddMinutes(16) : null,
                LastProtectedApiRequestSource = hasActivityTelemetry ? "API gateway" : string.Empty,
                LastSessionStartAt = hasActivityTelemetry ? activityAt?.AddMinutes(7) : null,
                LastSessionStartSource = hasActivityTelemetry ? applicationName : string.Empty,
                LastExplicitLogoutAt = null,
                LastExplicitLogoutSource = "PWA session event"
            },
            CreatedAt = enrolledAt,
            UpdatedAt = now
        };
    }

    private static List<AuditRecord> SeedAuditRecords()
    {
        var now = DateTimeOffset.UtcNow;
        return
        [
            new AuditRecord
            {
                Id = Guid.NewGuid(), TenantId = AcmeTenantId, WorkspaceId = EngineeringWorkspaceId,
                CorrelationId = Guid.NewGuid(), OccurredAt = now.AddMinutes(-3), ActorUserId = DemoActorId,
                ActorDisplayName = "Mina Patel", ActorRole = "Customer Admin", Action = "Device approved",
                TargetType = "Device", TargetId = Guid.Parse("00000000-0000-4000-8000-000000000005"),
                TargetDisplayName = "DV-20459 · ThinkPad X1 Carbon", Outcome = "Success",
                Reason = "Corporate-owned device verified against Intune."
            },
            new AuditRecord
            {
                Id = Guid.NewGuid(), TenantId = AcmeTenantId, WorkspaceId = ProductionWorkspaceId,
                CorrelationId = Guid.NewGuid(), OccurredAt = now.AddMinutes(-8), ActorUserId = Guid.Empty,
                ActorDisplayName = "Policy Engine", ActorRole = "System", Action = "Access request denied",
                TargetType = "Device", TargetId = Guid.Parse("00000000-0000-4000-8000-000000000002"),
                TargetDisplayName = "DV-20479 · iPhone 15 Pro", Outcome = "Denied",
                Reason = "Device has a non-compliant posture."
            },
            new AuditRecord
            {
                Id = Guid.NewGuid(), TenantId = AcmeTenantId, WorkspaceId = ProductionWorkspaceId,
                CorrelationId = Guid.NewGuid(), OccurredAt = now.AddMinutes(-15), ActorUserId = Guid.Empty,
                ActorDisplayName = "Intune Connector", ActorRole = "Integration", Action = "Device sync completed",
                TargetType = "Workspace", TargetId = ProductionWorkspaceId,
                TargetDisplayName = "Production workspace", Outcome = "Success",
                Reason = "48 managed-device records synchronized."
            },
            new AuditRecord
            {
                Id = Guid.Parse("00000000-0000-4000-8000-000000000016"),
                TenantId = AcmeTenantId,
                WorkspaceId = ProductionWorkspaceId,
                CorrelationId = Guid.Parse("00000000-0000-4000-8000-000000000017"),
                OccurredAt = now.AddHours(-3),
                ActorUserId = Guid.Empty,
                ActorDisplayName = "Intune Connector",
                ActorRole = "Integration",
                Action = "MDM_SYNC_FAILED",
                TargetType = "Workspace",
                TargetId = ProductionWorkspaceId,
                TargetDisplayName = "Production workspace",
                Outcome = "Failure",
                Reason = "A sample provider timeout was recorded for dashboard health."
            }
        ];
    }
}