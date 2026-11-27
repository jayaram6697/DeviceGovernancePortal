using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127240000_AddPortalSettings")]
public partial class AddPortalSettings : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "PortalSettings",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                WorkspaceId = table.Column<Guid>(type: "uuid", nullable: false),
                TimeZoneId = table.Column<string>(type: "text", nullable: false),
                RequireSecondApprovalForWipe = table.Column<bool>(type: "boolean", nullable: false),
                FreshnessWindowMinutes = table.Column<int>(type: "integer", nullable: false),
                SessionLengthHours = table.Column<int>(type: "integer", nullable: false),
                BlockedReasonsJson = table.Column<string>(type: "text", nullable: false),
                UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_PortalSettings", settings => settings.Id));

        migrationBuilder.CreateIndex(
            name: "IX_PortalSettings_TenantId_WorkspaceId",
            table: "PortalSettings",
            columns: new[] { "TenantId", "WorkspaceId" },
            unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropTable(name: "PortalSettings");
}
