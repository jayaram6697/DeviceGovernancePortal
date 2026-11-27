using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127220000_AddReportExportHistory")]
public partial class AddReportExportHistory : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "ReportExportRecords",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                WorkspaceId = table.Column<Guid>(type: "uuid", nullable: false),
                ReportType = table.Column<string>(type: "text", nullable: false),
                Format = table.Column<string>(type: "text", nullable: false),
                FiltersJson = table.Column<string>(type: "text", nullable: false),
                RowCount = table.Column<int>(type: "integer", nullable: false),
                FileName = table.Column<string>(type: "text", nullable: false),
                CorrelationId = table.Column<Guid>(type: "uuid", nullable: false),
                RequestedBy = table.Column<string>(type: "text", nullable: false),
                GeneratedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_ReportExportRecords", report => report.Id));

        migrationBuilder.CreateIndex(
            name: "IX_ReportExportRecords_TenantId_WorkspaceId_GeneratedAt",
            table: "ReportExportRecords",
            columns: new[] { "TenantId", "WorkspaceId", "GeneratedAt" });
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropTable(name: "ReportExportRecords");
}
