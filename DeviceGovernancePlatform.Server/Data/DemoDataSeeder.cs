using DeviceGovernancePlatform.Server.Services;
using DeviceGovernancePlatform.Server.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DeviceGovernancePlatform.Server.Data;

public sealed class DemoDataSeeder(
    DataContext dataContext,
    IDeviceGovernanceStore demoStore,
    IHostEnvironment environment,
    IConfiguration configuration)
{
    private static readonly Guid[] TenantIds =
    [
        InMemoryDeviceGovernanceStore.AcmeTenantId,
        InMemoryDeviceGovernanceStore.NorthwindTenantId,
        InMemoryDeviceGovernanceStore.ContosoTenantId
    ];

    private static readonly Guid[] WorkspaceIds =
    [
        InMemoryDeviceGovernanceStore.ProductionWorkspaceId,
        InMemoryDeviceGovernanceStore.EngineeringWorkspaceId,
        InMemoryDeviceGovernanceStore.CorporateWorkspaceId
    ];

    public async Task SeedIfEmptyAsync(CancellationToken cancellationToken = default)
    {
        await EnsureDevelopmentSampleUserAsync(cancellationToken);
        await EnsureConfiguredFirstAdminAsync(cancellationToken);

        var devices = TenantIds
            .SelectMany(tenantId => WorkspaceIds.SelectMany(workspaceId =>
                demoStore.GetDevices(tenantId, workspaceId)))
            .ToArray();
        var auditRecords = TenantIds
            .SelectMany(tenantId => WorkspaceIds.SelectMany(workspaceId =>
                demoStore.GetAuditRecords(tenantId, workspaceId)))
            .ToArray();
        var applications = CreateSeedApplications();
        var workspaceDefinitions = new[]
        {
            (InMemoryDeviceGovernanceStore.ProductionWorkspaceId, "Production", "Primary business workspace"),
            (InMemoryDeviceGovernanceStore.EngineeringWorkspaceId, "Engineering", "Product and engineering"),
            (InMemoryDeviceGovernanceStore.CorporateWorkspaceId, "Corporate", "Corporate teams")
        };
        var workspaces = TenantIds.SelectMany(tenantId => workspaceDefinitions.Select(definition =>
        {
            var now = DateTimeOffset.UtcNow;
            return new ManagedWorkspaceRecord
            {
                Id = definition.Item1,
                TenantId = tenantId,
                Name = definition.Item2,
                Description = definition.Item3,
                IsEnabled = true,
                CreatedAt = now,
                UpdatedAt = now
            };
        })).ToArray();
        var trackingPolicies = TenantIds.SelectMany(tenantId => workspaceDefinitions.Select(definition =>
        {
            return new TrackingPolicyRecord
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                WorkspaceId = definition.Item1,
                ActiveWithinHours = 24,
                InactiveAfterDays = 7,
                DormantAfterDays = 30,
                RetentionDays = 365,
                UpdatedAt = DateTimeOffset.UtcNow
            };
        })).ToArray();

        var existingDeviceIds = (await dataContext.DeviceMasterRecords
            .Select(device => new { device.Id, device.LastObservedIp })
            .ToListAsync(cancellationToken))
            .ToDictionary(device => device.Id);
        var missingDevices = devices.Where(device => !existingDeviceIds.ContainsKey(device.Id)).ToArray();
        var deviceMetadata = devices.ToDictionary(device => device.Id);
        var hasMetadataUpdates = false;
        foreach (var existing in await dataContext.DeviceMasterRecords.ToListAsync(cancellationToken))
        {
            if (existing.LastObservedIp is null && deviceMetadata.TryGetValue(existing.Id, out var seeded))
            {
                dataContext.Entry(existing).Property(device => device.Ownership).CurrentValue = seeded.Ownership;
                dataContext.Entry(existing).Property(device => device.LastObservedIp).CurrentValue = seeded.LastObservedIp;
                dataContext.Entry(existing).Property(device => device.MdmProvider).CurrentValue = seeded.MdmProvider;
                hasMetadataUpdates = true;
            }

            if (existing.EnrollmentSource == "MDM enrollment" && deviceMetadata.TryGetValue(existing.Id, out seeded))
            {
                dataContext.Entry(existing).Property(device => device.EnrollmentSource).CurrentValue = seeded.EnrollmentSource;
                dataContext.Entry(existing).Property(device => device.FailedSecurityRuleDetails).CurrentValue = seeded.FailedSecurityRuleDetails;
                dataContext.Entry(existing).Property(device => device.PolicyVersion).CurrentValue = seeded.PolicyVersion;
                dataContext.Entry(existing).Property(device => device.ApprovalRequestedAt).CurrentValue = seeded.ApprovalRequestedAt;
                dataContext.Entry(existing).Property(device => device.PossibleDuplicate).CurrentValue = seeded.PossibleDuplicate;
                hasMetadataUpdates = true;
            }

            if (deviceMetadata.TryGetValue(existing.Id, out var complianceSeed))
            {
                if (string.IsNullOrWhiteSpace(existing.FailedComplianceRuleIds)
                    && !string.IsNullOrWhiteSpace(complianceSeed.FailedComplianceRuleIds))
                {
                    dataContext.Entry(existing).Property(device => device.FailedComplianceRuleIds).CurrentValue =
                        complianceSeed.FailedComplianceRuleIds;
                    hasMetadataUpdates = true;
                }

                if ((string.IsNullOrWhiteSpace(existing.FailedSecurityRuleDetails)
                    || existing.FailedSecurityRuleDetails == "Device encryption is turned off")
                    && !string.IsNullOrWhiteSpace(complianceSeed.FailedSecurityRuleDetails))
                {
                    dataContext.Entry(existing).Property(device => device.FailedSecurityRuleDetails).CurrentValue =
                        complianceSeed.FailedSecurityRuleDetails;
                    hasMetadataUpdates = true;
                }

                if (string.IsNullOrWhiteSpace(existing.ComplianceFixSuggestion)
                    && !string.IsNullOrWhiteSpace(complianceSeed.ComplianceFixSuggestion))
                {
                    dataContext.Entry(existing).Property(device => device.ComplianceFixSuggestion).CurrentValue =
                        complianceSeed.ComplianceFixSuggestion;
                    hasMetadataUpdates = true;
                }
            }
        }

        var existingAuditKeys = (await dataContext.AuditRecords
            .Select(record => new
            {
                record.TenantId,
                record.WorkspaceId,
                record.Action,
                record.TargetId,
                record.Outcome
            })
            .ToListAsync(cancellationToken))
            .Select(record => (record.TenantId, record.WorkspaceId, record.Action, record.TargetId, record.Outcome))
            .ToHashSet();
        var missingAuditRecords = auditRecords
            .Where(record => existingAuditKeys.Add((
                record.TenantId,
                record.WorkspaceId,
                record.Action,
                record.TargetId,
                record.Outcome)))
            .ToArray();

        var existingApplicationKeys = (await dataContext.WorkApplications
            .Select(application => new { application.TenantId, application.AppId })
            .ToListAsync(cancellationToken))
            .Select(application => (application.TenantId, application.AppId))
            .ToHashSet();
        var missingApplications = applications
            .Where(application => existingApplicationKeys.Add((application.TenantId, application.AppId)))
            .ToArray();
        var existingWorkspaceKeys = (await dataContext.ManagedWorkspaces
            .Select(workspace => new { workspace.TenantId, workspace.Id })
            .ToListAsync(cancellationToken))
            .Select(workspace => (workspace.TenantId, workspace.Id))
            .ToHashSet();
        var missingWorkspaces = workspaces
            .Where(workspace => existingWorkspaceKeys.Add((workspace.TenantId, workspace.Id)))
            .ToArray();
        var existingTrackingPolicyKeys = (await dataContext.TrackingPolicies
            .Select(policy => new { policy.TenantId, policy.WorkspaceId })
            .ToListAsync(cancellationToken))
            .Select(policy => (policy.TenantId, policy.WorkspaceId))
            .ToHashSet();
        var missingTrackingPolicies = trackingPolicies
            .Where(policy => existingTrackingPolicyKeys.Add((policy.TenantId, policy.WorkspaceId)))
            .ToArray();

        if (missingDevices.Length == 0 && missingAuditRecords.Length == 0
            && missingApplications.Length == 0 && missingWorkspaces.Length == 0
            && missingTrackingPolicies.Length == 0 && !hasMetadataUpdates)
        {
            return;
        }

        dataContext.DeviceMasterRecords.AddRange(missingDevices);
        dataContext.AuditRecords.AddRange(missingAuditRecords);
        dataContext.WorkApplications.AddRange(missingApplications);
        dataContext.ManagedWorkspaces.AddRange(missingWorkspaces);
        dataContext.TrackingPolicies.AddRange(missingTrackingPolicies);
        await dataContext.SaveChangesAsync(cancellationToken);
    }

    private async Task EnsureDevelopmentSampleUserAsync(CancellationToken cancellationToken)
    {
        if (!environment.IsDevelopment()
            || await dataContext.PortalUsers.AnyAsync(user =>
                user.TenantId == InMemoryDeviceGovernanceStore.AcmeTenantId
                && user.Email == "alex.mercer@acme.io", cancellationToken))
        {
            return;
        }

        var user = new PortalUserRecord
        {
            Id = Guid.Parse("dddddddd-dddd-4ddd-8ddd-dddddddddddd"),
            TenantId = InMemoryDeviceGovernanceStore.AcmeTenantId,
            DisplayName = "Customer IT Administrator",
            Email = "alex.mercer@acme.io",
            PasswordHash = string.Empty,
            Role = "SystemAdmin",
            WorkspaceIdsJson = System.Text.Json.JsonSerializer.Serialize(WorkspaceIds),
            IsEnabled = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var randomPassword = Convert.ToBase64String(
            System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        user.PasswordHash = new PasswordHasher<PortalUserRecord>()
            .HashPassword(user, randomPassword);
        dataContext.PortalUsers.Add(user);
        await dataContext.SaveChangesAsync(cancellationToken);
    }

    private async Task EnsureConfiguredFirstAdminAsync(CancellationToken cancellationToken)
    {
        if (environment.IsDevelopment()
            || await dataContext.PortalUsers.AnyAsync(cancellationToken))
        {
            return;
        }

        var displayName = configuration["PortalAdmin:Name"]?.Trim();
        var email = configuration["PortalAdmin:Email"]?.Trim().ToLowerInvariant();
        var password = configuration["PortalAdmin:Password"];
        if (string.IsNullOrWhiteSpace(displayName)
            || displayName.Length > 120
            || !System.Net.Mail.MailAddress.TryCreate(email, out _)
            || string.IsNullOrWhiteSpace(password)
            || password.Length < 12
            || password.Length > 256)
        {
            throw new InvalidOperationException(
                "Set PortalAdmin:Name, PortalAdmin:Email, and a 12- to 256-character PortalAdmin:Password before first production startup.");
        }

        var user = new PortalUserRecord
        {
            Id = Guid.NewGuid(),
            TenantId = InMemoryDeviceGovernanceStore.AcmeTenantId,
            DisplayName = displayName,
            Email = email,
            PasswordHash = string.Empty,
            Role = "SystemAdmin",
            WorkspaceIdsJson = System.Text.Json.JsonSerializer.Serialize(WorkspaceIds),
            IsEnabled = true,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        user.PasswordHash = new PasswordHasher<PortalUserRecord>()
            .HashPassword(user, password);
        dataContext.PortalUsers.Add(user);
        await dataContext.SaveChangesAsync(cancellationToken);
    }

    private static WorkApplicationRecord[] CreateSeedApplications()
    {
        var allowedWorkspaces = string.Join(";", WorkspaceIds);
        var applicationDefinitions = new[]
        {
            ("GateLogiq Workspace", "https://workspace.example.com", "com.gatelogiq.workspace", "[\"pwa.access\",\"workspace.read\"]"),
            ("GateLogiq Support", "https://support.example.com", "com.gatelogiq.support", "[\"pwa.access\",\"support.read\"]"),
            ("GateLogiq Analytics", "https://analytics.example.com", "com.gatelogiq.analytics", "[\"pwa.access\",\"analytics.read\"]")
        };
        var now = DateTimeOffset.UtcNow;

        return TenantIds.SelectMany(tenantId => applicationDefinitions.Select((definition, index) =>
        {
            var (name, webAddress, appId, apiScopes) = definition;
            return new WorkApplicationRecord
            {
                Id = Guid.Parse($"a1000000-0000-4000-8000-{tenantId.ToString("N")[..8]}{(index + 1):D4}"),
                TenantId = tenantId,
                Name = name,
                WebAddress = webAddress,
                AppId = appId,
                AllowedWorkspaceIds = allowedWorkspaces,
                ApiScopes = apiScopes,
                IsEnabled = true,
                CreatedAt = now,
                UpdatedAt = now
            };
        })).ToArray();
    }
}
