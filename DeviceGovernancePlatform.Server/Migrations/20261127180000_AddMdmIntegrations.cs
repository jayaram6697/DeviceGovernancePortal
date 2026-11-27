using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127180000_AddMdmIntegrations")]
public partial class AddMdmIntegrations : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "MdmIntegrationSettings",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                WorkspaceId = table.Column<Guid>(type: "uuid", nullable: false),
                ProviderId = table.Column<string>(type: "text", nullable: false),
                IsConnected = table.Column<bool>(type: "boolean", nullable: false),
                ConsentGranted = table.Column<bool>(type: "boolean", nullable: false),
                TenantIdentifier = table.Column<string>(type: "text", nullable: false),
                ClientId = table.Column<string>(type: "text", nullable: false),
                EncryptedClientSecret = table.Column<string>(type: "text", nullable: false),
                ScheduleMinutes = table.Column<int>(type: "integer", nullable: false),
                LastSyncAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                LastSyncResult = table.Column<string>(type: "text", nullable: false),
                LastDevicesSynced = table.Column<int>(type: "integer", nullable: false),
                LastSyncError = table.Column<string>(type: "text", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_MdmIntegrationSettings", settings => settings.Id));

        migrationBuilder.CreateTable(
            name: "MdmSyncHistoryRecords",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                WorkspaceId = table.Column<Guid>(type: "uuid", nullable: false),
                ProviderId = table.Column<string>(type: "text", nullable: false),
                CorrelationId = table.Column<Guid>(type: "uuid", nullable: false),
                OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                ActorUserId = table.Column<Guid>(type: "uuid", nullable: false),
                ActorDisplayName = table.Column<string>(type: "text", nullable: false),
                Outcome = table.Column<string>(type: "text", nullable: false),
                DevicesUpdated = table.Column<int>(type: "integer", nullable: false),
                ErrorMessage = table.Column<string>(type: "text", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_MdmSyncHistoryRecords", history => history.Id));

        migrationBuilder.CreateIndex(
            name: "IX_MdmIntegrationSettings_TenantId_WorkspaceId_ProviderId",
            table: "MdmIntegrationSettings",
            columns: new[] { "TenantId", "WorkspaceId", "ProviderId" },
            unique: true);
        migrationBuilder.CreateIndex(
            name: "IX_MdmSyncHistoryRecords_TenantId_WorkspaceId_OccurredAt",
            table: "MdmSyncHistoryRecords",
            columns: new[] { "TenantId", "WorkspaceId", "OccurredAt" });
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "MdmIntegrationSettings");
        migrationBuilder.DropTable(name: "MdmSyncHistoryRecords");
    }
}
