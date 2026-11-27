using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127210000_AddWorkspaceAlerts")]
public partial class AddWorkspaceAlerts : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "WorkspaceAlertRecords",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                WorkspaceId = table.Column<Guid>(type: "uuid", nullable: false),
                Fingerprint = table.Column<string>(type: "text", nullable: false),
                AlertType = table.Column<string>(type: "text", nullable: false),
                Title = table.Column<string>(type: "text", nullable: false),
                Description = table.Column<string>(type: "text", nullable: false),
                TargetId = table.Column<Guid>(type: "uuid", nullable: true),
                TargetDisplayName = table.Column<string>(type: "text", nullable: false),
                Status = table.Column<string>(type: "text", nullable: false),
                OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                AcknowledgedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                CorrelationId = table.Column<Guid>(type: "uuid", nullable: false),
                UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_WorkspaceAlertRecords", alert => alert.Id));

        migrationBuilder.CreateIndex(
            name: "IX_WorkspaceAlertRecords_TenantId_WorkspaceId_Fingerprint",
            table: "WorkspaceAlertRecords",
            columns: new[] { "TenantId", "WorkspaceId", "Fingerprint" },
            unique: true);
        migrationBuilder.CreateIndex(
            name: "IX_WorkspaceAlertRecords_TenantId_WorkspaceId_Status_OccurredAt",
            table: "WorkspaceAlertRecords",
            columns: new[] { "TenantId", "WorkspaceId", "Status", "OccurredAt" });
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropTable(name: "WorkspaceAlertRecords");
}
