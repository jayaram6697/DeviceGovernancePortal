using DeviceGovernancePlatform.Server.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace DeviceGovernancePlatform.Server.Data;

public sealed class DataContext(DbContextOptions<DataContext> options) : DbContext(options)
{
    private static readonly ValueConverter<DateTimeOffset, long> DateTimeOffsetConverter = new(
        value => value.UtcTicks,
        ticks => new DateTimeOffset(ticks, TimeSpan.Zero));

    private static readonly ValueConverter<DateTimeOffset?, long?> NullableDateTimeOffsetConverter = new(
        value => value.HasValue ? value.Value.UtcTicks : null,
        ticks => ticks.HasValue ? new DateTimeOffset(ticks.Value, TimeSpan.Zero) : null);

    public DbSet<DeviceMasterRecord> DeviceMasterRecords => Set<DeviceMasterRecord>();
    public DbSet<AuditRecord> AuditRecords => Set<AuditRecord>();
    public DbSet<WorkApplicationRecord> WorkApplications => Set<WorkApplicationRecord>();
    public DbSet<MdmIntegrationSettings> MdmIntegrationSettings => Set<MdmIntegrationSettings>();
    public DbSet<MdmSyncHistoryRecord> MdmSyncHistoryRecords => Set<MdmSyncHistoryRecord>();
    public DbSet<RemoteCommandRecord> RemoteCommandRecords => Set<RemoteCommandRecord>();
    public DbSet<WorkspaceAlertRecord> WorkspaceAlertRecords => Set<WorkspaceAlertRecord>();
    public DbSet<ReportExportRecord> ReportExportRecords => Set<ReportExportRecord>();
    public DbSet<ManagedWorkspaceRecord> ManagedWorkspaces => Set<ManagedWorkspaceRecord>();
    public DbSet<PortalSettingsRecord> PortalSettings => Set<PortalSettingsRecord>();
    public DbSet<PortalUserRecord> PortalUsers => Set<PortalUserRecord>();
    public DbSet<TrackingPolicyRecord> TrackingPolicies => Set<TrackingPolicyRecord>();

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        PrepareAuditRecords();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(
        bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default)
    {
        PrepareAuditRecords();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    public async Task EnsureAuditIntegrityAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
        {
            var columns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var connection = Database.GetDbConnection();
            var closeConnection = connection.State != ConnectionState.Open;
            if (closeConnection)
            {
                await connection.OpenAsync(cancellationToken);
            }

            try
            {
                await using var command = connection.CreateCommand();
                command.CommandText = "PRAGMA table_info('AuditRecords');";
                await using var reader = await command.ExecuteReaderAsync(cancellationToken);
                while (await reader.ReadAsync(cancellationToken))
                {
                    columns.Add(reader.GetString(1));
                }
            }
            finally
            {
                if (closeConnection)
                {
                    await connection.CloseAsync();
                }
            }

            if (!columns.Contains("PreviousHash"))
            {
                await Database.ExecuteSqlRawAsync(
                    "ALTER TABLE \"AuditRecords\" ADD COLUMN \"PreviousHash\" TEXT NOT NULL DEFAULT '';",
                    cancellationToken);
            }
            if (!columns.Contains("EntryHash"))
            {
                await Database.ExecuteSqlRawAsync(
                    "ALTER TABLE \"AuditRecords\" ADD COLUMN \"EntryHash\" TEXT NOT NULL DEFAULT '';",
                    cancellationToken);
            }
        }

        var records = await AuditRecords
            .AsNoTracking()
            .OrderBy(record => record.TenantId)
            .ThenBy(record => record.WorkspaceId)
            .ThenBy(record => record.OccurredAt)
            .ThenBy(record => record.Id)
            .ToListAsync(cancellationToken);

        foreach (var group in records.GroupBy(record => new { record.TenantId, record.WorkspaceId }))
        {
            var isLegacyChain = group.All(record =>
                string.IsNullOrEmpty(record.PreviousHash) && string.IsNullOrEmpty(record.EntryHash));
            var previousHash = string.Empty;
            foreach (var record in group)
            {
                var entryHash = ComputeAuditHash(record, previousHash);
                if (isLegacyChain)
                {
                    await Database.ExecuteSqlInterpolatedAsync(
                        $"""
                        UPDATE "AuditRecords"
                        SET "PreviousHash" = {previousHash}, "EntryHash" = {entryHash}
                        WHERE "Id" = {record.Id}
                        """,
                        cancellationToken);
                }
                previousHash = entryHash;
            }
        }

        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
        {
            await Database.ExecuteSqlRawAsync(
                """
                CREATE TRIGGER IF NOT EXISTS "TR_AuditRecords_Immutable_Update"
                BEFORE UPDATE ON "AuditRecords"
                BEGIN
                    SELECT RAISE(ABORT, 'Audit records are append-only.');
                END;
                CREATE TRIGGER IF NOT EXISTS "TR_AuditRecords_Immutable_Delete"
                BEFORE DELETE ON "AuditRecords"
                BEGIN
                    SELECT RAISE(ABORT, 'Audit records are append-only.');
                END;
                """,
                cancellationToken);
        }
        else if (Database.ProviderName == "Npgsql.EntityFrameworkCore.PostgreSQL")
        {
            await Database.ExecuteSqlRawAsync(
                """
                CREATE OR REPLACE FUNCTION prevent_audit_record_mutation()
                RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'Audit records are append-only.';
                END;
                $$ LANGUAGE plpgsql;
                DROP TRIGGER IF EXISTS "TR_AuditRecords_Immutable" ON "AuditRecords";
                CREATE TRIGGER "TR_AuditRecords_Immutable"
                BEFORE UPDATE OR DELETE ON "AuditRecords"
                FOR EACH ROW EXECUTE FUNCTION prevent_audit_record_mutation();
                """,
                cancellationToken);
        }
    }

    private void PrepareAuditRecords()
    {
        var entries = ChangeTracker.Entries<AuditRecord>().ToArray();
        if (entries.Any(entry => entry.State is EntityState.Modified or EntityState.Deleted))
        {
            throw new InvalidOperationException("Audit records are append-only.");
        }

        foreach (var group in entries
            .Where(entry => entry.State == EntityState.Added)
            .GroupBy(entry => new { entry.Entity.TenantId, entry.Entity.WorkspaceId }))
        {
            var lastRecord = AuditRecords
                .AsNoTracking()
                .Where(record => record.TenantId == group.Key.TenantId
                    && record.WorkspaceId == group.Key.WorkspaceId)
                .OrderByDescending(record => record.OccurredAt)
                .ThenByDescending(record => record.Id)
                .FirstOrDefault();
            var previousHash = lastRecord?.EntryHash ?? string.Empty;

            foreach (var entry in group.OrderBy(item => item.Entity.OccurredAt).ThenBy(item => item.Entity.Id))
            {
                var record = entry.Entity with { PreviousHash = previousHash };
                var entryHash = ComputeAuditHash(record, previousHash);
                entry.CurrentValues.SetValues(record with { EntryHash = entryHash });
                previousHash = entryHash;
            }
        }
    }

    public static string ComputeAuditHash(AuditRecord record, string previousHash)
    {
        var canonicalRecord = JsonSerializer.Serialize(new
        {
            record.Id,
            record.TenantId,
            record.WorkspaceId,
            record.CorrelationId,
            OccurredAt = record.OccurredAt.ToUniversalTime().ToString("O"),
            record.ActorUserId,
            record.ActorDisplayName,
            record.ActorRole,
            record.Action,
            record.TargetType,
            record.TargetId,
            record.TargetDisplayName,
            record.Outcome,
            record.Reason,
            PreviousHash = previousHash
        });
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonicalRecord)));
    }

    public async Task EnsureSqliteLifecycleStateColumnAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        var connection = Database.GetDbConnection();
        var closeConnection = connection.State != ConnectionState.Open;
        if (closeConnection)
        {
            await connection.OpenAsync(cancellationToken);
        }

        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = "PRAGMA table_info('DeviceMasterRecords');";
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            var hasLifecycleState = false;
            while (await reader.ReadAsync(cancellationToken))
            {
                if (reader.GetString(1) == "LifecycleState")
                {
                    hasLifecycleState = true;
                    break;
                }
            }
            await reader.DisposeAsync();

            if (!hasLifecycleState)
            {
                await Database.ExecuteSqlRawAsync(
                    "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"LifecycleState\" TEXT NOT NULL DEFAULT 'Active';",
                    cancellationToken);
            }

            await using var indexCommand = connection.CreateCommand();
            indexCommand.CommandText = """
                SELECT COUNT(*)
                FROM (
                    SELECT TenantId, WorkspaceId, DisplayId
                    FROM DeviceMasterRecords
                    GROUP BY TenantId, WorkspaceId, DisplayId
                    HAVING COUNT(*) > 1
                );
                """;
            var duplicateDisplayIdGroups = Convert.ToInt64(await indexCommand.ExecuteScalarAsync(cancellationToken));
            if (duplicateDisplayIdGroups > 0)
            {
                throw new InvalidOperationException(
                    $"Cannot enforce unique device IDs: {duplicateDisplayIdGroups} duplicate ID group(s) exist in the SQLite database.");
            }

            indexCommand.CommandText = """
                CREATE UNIQUE INDEX IF NOT EXISTS "UX_DeviceMasterRecords_TenantId_WorkspaceId_DisplayId"
                    ON "DeviceMasterRecords" ("TenantId", "WorkspaceId", "DisplayId");
                DROP INDEX IF EXISTS "IX_DeviceMasterRecords_TenantId_WorkspaceId_DisplayId";
                """;
            await indexCommand.ExecuteNonQueryAsync(cancellationToken);
        }
        finally
        {
            if (closeConnection)
            {
                await connection.CloseAsync();
            }
        }
    }

    public async Task EnsureSqliteInventoryColumnsAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        var connection = Database.GetDbConnection();
        var closeConnection = connection.State != ConnectionState.Open;
        if (closeConnection)
        {
            await connection.OpenAsync(cancellationToken);
        }

        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = "PRAGMA table_info('DeviceMasterRecords');";
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            var columns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            while (await reader.ReadAsync(cancellationToken))
            {
                columns.Add(reader.GetString(1));
            }
            await reader.DisposeAsync();

            if (!columns.Contains("Ownership"))
            {
                await Database.ExecuteSqlRawAsync(
                    "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"Ownership\" TEXT NOT NULL DEFAULT 'Corporate';",
                    cancellationToken);
            }

            if (!columns.Contains("LastObservedIp"))
            {
                await Database.ExecuteSqlRawAsync(
                    "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"LastObservedIp\" TEXT NULL;",
                    cancellationToken);
            }

            var approvalColumns = new[]
            {
                "EnrollmentSource",
                "FailedSecurityRuleDetails",
                "FailedComplianceRuleIds",
                "ComplianceFixSuggestion",
                "PolicyVersion",
                "ApprovalRequestedAt",
                "PossibleDuplicate"
            };
            foreach (var name in approvalColumns)
            {
                if (!columns.Contains(name))
                {
                    var sql = name switch
                    {
                        "EnrollmentSource" => "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"EnrollmentSource\" TEXT NOT NULL DEFAULT 'MDM enrollment';",
                        "FailedSecurityRuleDetails" => "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"FailedSecurityRuleDetails\" TEXT NOT NULL DEFAULT '';",
                        "FailedComplianceRuleIds" => "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"FailedComplianceRuleIds\" TEXT NOT NULL DEFAULT '';",
                        "ComplianceFixSuggestion" => "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"ComplianceFixSuggestion\" TEXT NOT NULL DEFAULT '';",
                        "PolicyVersion" => "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"PolicyVersion\" TEXT NOT NULL DEFAULT 'DG-2026.11';",
                        "ApprovalRequestedAt" => "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"ApprovalRequestedAt\" INTEGER NULL;",
                        "PossibleDuplicate" => "ALTER TABLE \"DeviceMasterRecords\" ADD COLUMN \"PossibleDuplicate\" INTEGER NOT NULL DEFAULT 0;",
                        _ => throw new InvalidOperationException($"Unexpected approval metadata column: {name}")
                    };
                    await Database.ExecuteSqlRawAsync(
                        sql,
                        cancellationToken);
                }
            }
        }
        finally
        {
            if (closeConnection)
            {
                await connection.CloseAsync();
            }
        }
    }

    public async Task EnsureSqliteApplicationTableAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "WorkApplications" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_WorkApplications" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "Name" TEXT NOT NULL,
                "WebAddress" TEXT NOT NULL,
                "AppId" TEXT NOT NULL,
                "AllowedWorkspaceIds" TEXT NOT NULL,
                "ApiScopes" TEXT NOT NULL,
                "IsEnabled" INTEGER NOT NULL,
                "CreatedAt" INTEGER NOT NULL,
                "UpdatedAt" INTEGER NOT NULL
            );
            """,
            cancellationToken);
        await Database.ExecuteSqlRawAsync(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WorkApplications_TenantId_AppId"
                ON "WorkApplications" ("TenantId", "AppId");
            """,
            cancellationToken);
    }

    public async Task EnsureSqliteRemoteCommandTablesAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "RemoteCommandRecords" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_RemoteCommandRecords" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "WorkspaceId" TEXT NOT NULL,
                "DeviceId" TEXT NOT NULL,
                "ProviderId" TEXT NOT NULL,
                "Command" TEXT NOT NULL,
                "Reason" TEXT NOT NULL,
                "Status" TEXT NOT NULL,
                "ProviderOperationId" TEXT NOT NULL,
                "FailureReason" TEXT NOT NULL,
                "CorrelationId" TEXT NOT NULL,
                "RequestedByUserId" TEXT NOT NULL,
                "RequestedBy" TEXT NOT NULL,
                "RequestedAt" INTEGER NOT NULL,
                "UpdatedAt" INTEGER NOT NULL,
                "RequiresSecondApproval" INTEGER NOT NULL,
                "SecondApprovalStatus" TEXT NOT NULL,
                "SecondApprovedByUserId" TEXT NOT NULL,
                "SecondApprovedBy" TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_RemoteCommandRecords_TenantId_WorkspaceId_RequestedAt"
                ON "RemoteCommandRecords" ("TenantId", "WorkspaceId", "RequestedAt");
            CREATE INDEX IF NOT EXISTS "IX_RemoteCommandRecords_DeviceId_RequestedAt"
                ON "RemoteCommandRecords" ("DeviceId", "RequestedAt");
            """,
            cancellationToken);
    }

    public async Task EnsureSqliteAlertTablesAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "WorkspaceAlertRecords" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_WorkspaceAlertRecords" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "WorkspaceId" TEXT NOT NULL,
                "Fingerprint" TEXT NOT NULL,
                "AlertType" TEXT NOT NULL,
                "Title" TEXT NOT NULL,
                "Description" TEXT NOT NULL,
                "TargetId" TEXT NULL,
                "TargetDisplayName" TEXT NOT NULL,
                "Status" TEXT NOT NULL,
                "OccurredAt" INTEGER NOT NULL,
                "AcknowledgedAt" INTEGER NULL,
                "CorrelationId" TEXT NOT NULL,
                "UpdatedAt" INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WorkspaceAlertRecords_TenantId_WorkspaceId_Fingerprint"
                ON "WorkspaceAlertRecords" ("TenantId", "WorkspaceId", "Fingerprint");
            CREATE INDEX IF NOT EXISTS "IX_WorkspaceAlertRecords_TenantId_WorkspaceId_Status_OccurredAt"
                ON "WorkspaceAlertRecords" ("TenantId", "WorkspaceId", "Status", "OccurredAt");
            """,
            cancellationToken);
    }

    public async Task EnsureSqliteReportTablesAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "ReportExportRecords" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_ReportExportRecords" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "WorkspaceId" TEXT NOT NULL,
                "ReportType" TEXT NOT NULL,
                "Format" TEXT NOT NULL,
                "FiltersJson" TEXT NOT NULL,
                "RowCount" INTEGER NOT NULL,
                "FileName" TEXT NOT NULL,
                "CorrelationId" TEXT NOT NULL,
                "RequestedBy" TEXT NOT NULL,
                "GeneratedAt" INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_ReportExportRecords_TenantId_WorkspaceId_GeneratedAt"
                ON "ReportExportRecords" ("TenantId", "WorkspaceId", "GeneratedAt");
            """,
            cancellationToken);
    }

    public async Task EnsureSqliteWorkspaceTablesAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "ManagedWorkspaces" (
                "Id" TEXT NOT NULL,
                "TenantId" TEXT NOT NULL,
                "Name" TEXT NOT NULL,
                "Description" TEXT NOT NULL,
                "IsEnabled" INTEGER NOT NULL,
                "CreatedAt" INTEGER NOT NULL,
                "UpdatedAt" INTEGER NOT NULL,
                CONSTRAINT "PK_ManagedWorkspaces" PRIMARY KEY ("TenantId", "Id")
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_ManagedWorkspaces_TenantId_Name"
                ON "ManagedWorkspaces" ("TenantId", "Name");
            CREATE INDEX IF NOT EXISTS "IX_ManagedWorkspaces_TenantId"
                ON "ManagedWorkspaces" ("TenantId");
            """,
            cancellationToken);
    }

    public async Task EnsureSqlitePortalSettingsTablesAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "PortalSettings" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_PortalSettings" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "WorkspaceId" TEXT NOT NULL,
                "TimeZoneId" TEXT NOT NULL,
                "RequireSecondApprovalForWipe" INTEGER NOT NULL,
                "FreshnessWindowMinutes" INTEGER NOT NULL,
                "SessionLengthHours" INTEGER NOT NULL,
                "BlockedReasonsJson" TEXT NOT NULL,
                "UpdatedAt" INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_PortalSettings_TenantId_WorkspaceId"
                ON "PortalSettings" ("TenantId", "WorkspaceId");
            """,
            cancellationToken);
    }

    public async Task EnsureSqlitePortalUserTablesAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "PortalUsers" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_PortalUsers" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "DisplayName" TEXT NOT NULL,
                "Email" TEXT NOT NULL,
                "PasswordHash" TEXT NOT NULL,
                "Role" TEXT NOT NULL,
                "WorkspaceIdsJson" TEXT NOT NULL,
                "IsEnabled" INTEGER NOT NULL,
                "CreatedAt" INTEGER NOT NULL,
                "UpdatedAt" INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_PortalUsers_Email"
                ON "PortalUsers" ("Email");
            CREATE INDEX IF NOT EXISTS "IX_PortalUsers_TenantId"
                ON "PortalUsers" ("TenantId");
            """,
            cancellationToken);
    }

    public async Task EnsureSqliteTrackingPolicyTableAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "TrackingPolicies" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_TrackingPolicies" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "WorkspaceId" TEXT NOT NULL,
                "ActiveWithinHours" INTEGER NOT NULL,
                "InactiveAfterDays" INTEGER NOT NULL,
                "DormantAfterDays" INTEGER NOT NULL,
                "RetentionDays" INTEGER NOT NULL,
                "UpdatedAt" INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_TrackingPolicies_TenantId_WorkspaceId"
                ON "TrackingPolicies" ("TenantId", "WorkspaceId");
            """,
            cancellationToken);
    }

    public async Task EnsureSqliteMdmIntegrationTablesAsync(CancellationToken cancellationToken = default)
    {
        if (Database.ProviderName != "Microsoft.EntityFrameworkCore.Sqlite")
        {
            return;
        }

        await Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS "MdmIntegrationSettings" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_MdmIntegrationSettings" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "WorkspaceId" TEXT NOT NULL,
                "ProviderId" TEXT NOT NULL,
                "IsConnected" INTEGER NOT NULL,
                "ConsentGranted" INTEGER NOT NULL,
                "TenantIdentifier" TEXT NOT NULL,
                "ClientId" TEXT NOT NULL,
                "EncryptedClientSecret" TEXT NOT NULL,
                "ScheduleMinutes" INTEGER NOT NULL,
                "LastSyncAt" INTEGER NULL,
                "LastSyncResult" TEXT NOT NULL,
                "LastDevicesSynced" INTEGER NOT NULL,
                "LastSyncError" TEXT NOT NULL,
                "CreatedAt" INTEGER NOT NULL,
                "UpdatedAt" INTEGER NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_MdmIntegrationSettings_TenantId_WorkspaceId_ProviderId"
                ON "MdmIntegrationSettings" ("TenantId", "WorkspaceId", "ProviderId");
            CREATE TABLE IF NOT EXISTS "MdmSyncHistoryRecords" (
                "Id" TEXT NOT NULL CONSTRAINT "PK_MdmSyncHistoryRecords" PRIMARY KEY,
                "TenantId" TEXT NOT NULL,
                "WorkspaceId" TEXT NOT NULL,
                "ProviderId" TEXT NOT NULL,
                "CorrelationId" TEXT NOT NULL,
                "OccurredAt" INTEGER NOT NULL,
                "ActorUserId" TEXT NOT NULL,
                "ActorDisplayName" TEXT NOT NULL,
                "Outcome" TEXT NOT NULL,
                "DevicesUpdated" INTEGER NOT NULL,
                "ErrorMessage" TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_MdmSyncHistoryRecords_TenantId_WorkspaceId_OccurredAt"
                ON "MdmSyncHistoryRecords" ("TenantId", "WorkspaceId", "OccurredAt");
            """,
            cancellationToken);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<DeviceMasterRecord>(entity =>
        {
            entity.HasKey(device => device.Id);
            entity.HasIndex(device => new { device.TenantId, device.WorkspaceId, device.DisplayId })
                .HasDatabaseName("UX_DeviceMasterRecords_TenantId_WorkspaceId_DisplayId")
                .IsUnique();
            entity.Property(device => device.ApprovalState).HasConversion<string>();
            entity.Property(device => device.ComplianceState).HasConversion<string>();
            entity.Property(device => device.LifecycleState).HasConversion<string>().HasDefaultValue(DeviceLifecycleState.Active);
            entity.Property(device => device.EnrollmentSource).HasDefaultValue("MDM enrollment");
            entity.Property(device => device.FailedSecurityRuleDetails).HasDefaultValue("");
            entity.Property(device => device.FailedComplianceRuleIds).HasDefaultValue("");
            entity.Property(device => device.ComplianceFixSuggestion).HasDefaultValue("");
            entity.Property(device => device.PolicyVersion).HasDefaultValue("DG-2026.11");
            entity.Property(device => device.PossibleDuplicate).HasDefaultValue(false);
            entity.OwnsOne(device => device.LastUsedSignals);
            entity.Navigation(device => device.LastUsedSignals).IsRequired();
        });

        modelBuilder.Entity<AuditRecord>(entity =>
        {
            entity.HasKey(record => record.Id);
            entity.HasIndex(record => new { record.TenantId, record.WorkspaceId, record.OccurredAt });
        });

        modelBuilder.Entity<WorkApplicationRecord>(entity =>
        {
            entity.HasKey(application => application.Id);
            entity.HasIndex(application => new { application.TenantId, application.AppId }).IsUnique();
        });

        modelBuilder.Entity<MdmIntegrationSettings>(entity =>
        {
            entity.HasKey(settings => settings.Id);
            entity.HasIndex(settings => new
            {
                settings.TenantId,
                settings.WorkspaceId,
                settings.ProviderId
            }).IsUnique();
        });

        modelBuilder.Entity<MdmSyncHistoryRecord>(entity =>
        {
            entity.HasKey(history => history.Id);
            entity.HasIndex(history => new
            {
                history.TenantId,
                history.WorkspaceId,
                history.OccurredAt
            });
        });

        modelBuilder.Entity<MdmIntegrationSettings>(entity =>
        {
            entity.HasKey(settings => settings.Id);
            entity.HasIndex(settings => new
                {
                    settings.TenantId,
                    settings.WorkspaceId,
                    settings.ProviderId
                })
                .IsUnique();
        });

        modelBuilder.Entity<MdmSyncHistoryRecord>(entity =>
        {
            entity.HasKey(history => history.Id);
            entity.HasIndex(history => new
            {
                history.TenantId,
                history.WorkspaceId,
                history.OccurredAt
            });
        });

        modelBuilder.Entity<RemoteCommandRecord>(entity =>
        {
            entity.HasKey(command => command.Id);
            entity.HasIndex(command => new
            {
                command.TenantId,
                command.WorkspaceId,
                command.RequestedAt
            });
            entity.HasIndex(command => new { command.DeviceId, command.RequestedAt });
        });

        modelBuilder.Entity<WorkspaceAlertRecord>(entity =>
        {
            entity.HasKey(alert => alert.Id);
            entity.HasIndex(alert => new { alert.TenantId, alert.WorkspaceId, alert.Fingerprint })
                .IsUnique();
            entity.HasIndex(alert => new { alert.TenantId, alert.WorkspaceId, alert.Status, alert.OccurredAt });
        });

        modelBuilder.Entity<ReportExportRecord>(entity =>
        {
            entity.HasKey(report => report.Id);
            entity.HasIndex(report => new { report.TenantId, report.WorkspaceId, report.GeneratedAt });
        });

        modelBuilder.Entity<ManagedWorkspaceRecord>(entity =>
        {
            entity.HasKey(workspace => new { workspace.TenantId, workspace.Id });
            entity.HasIndex(workspace => workspace.TenantId);
            entity.HasIndex(workspace => new { workspace.TenantId, workspace.Name }).IsUnique();
        });

        modelBuilder.Entity<PortalSettingsRecord>(entity =>
        {
            entity.HasKey(settings => settings.Id);
            entity.HasIndex(settings => new { settings.TenantId, settings.WorkspaceId }).IsUnique();
        });

        modelBuilder.Entity<PortalUserRecord>(entity =>
        {
            entity.HasKey(user => user.Id);
            entity.HasIndex(user => user.Email).IsUnique();
            entity.HasIndex(user => user.TenantId);
        });

        modelBuilder.Entity<TrackingPolicyRecord>(entity =>
        {
            entity.HasKey(policy => policy.Id);
            entity.HasIndex(policy => new { policy.TenantId, policy.WorkspaceId }).IsUnique();
            entity.Property(policy => policy.ActiveWithinHours).HasDefaultValue(24);
            entity.Property(policy => policy.InactiveAfterDays).HasDefaultValue(7);
            entity.Property(policy => policy.DormantAfterDays).HasDefaultValue(30);
            entity.Property(policy => policy.RetentionDays).HasDefaultValue(365);
        });

        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
        {
            foreach (var property in modelBuilder.Model.GetEntityTypes().SelectMany(entity => entity.GetProperties()))
            {
                if (property.ClrType == typeof(DateTimeOffset))
                {
                    property.SetValueConverter(DateTimeOffsetConverter);
                }
                else if (property.ClrType == typeof(DateTimeOffset?))
                {
                    property.SetValueConverter(NullableDateTimeOffsetConverter);
                }
            }
        }
    }
}
