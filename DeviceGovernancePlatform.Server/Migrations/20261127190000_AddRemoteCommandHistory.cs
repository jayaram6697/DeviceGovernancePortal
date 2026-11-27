using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127190000_AddRemoteCommandHistory")]
public partial class AddRemoteCommandHistory : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "RemoteCommandRecords",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                WorkspaceId = table.Column<Guid>(type: "uuid", nullable: false),
                DeviceId = table.Column<Guid>(type: "uuid", nullable: false),
                ProviderId = table.Column<string>(type: "text", nullable: false),
                Command = table.Column<string>(type: "text", nullable: false),
                Reason = table.Column<string>(type: "text", nullable: false),
                Status = table.Column<string>(type: "text", nullable: false),
                ProviderOperationId = table.Column<string>(type: "text", nullable: false),
                FailureReason = table.Column<string>(type: "text", nullable: false),
                CorrelationId = table.Column<Guid>(type: "uuid", nullable: false),
                RequestedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                RequestedBy = table.Column<string>(type: "text", nullable: false),
                RequestedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                RequiresSecondApproval = table.Column<bool>(type: "boolean", nullable: false),
                SecondApprovalStatus = table.Column<string>(type: "text", nullable: false),
                SecondApprovedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                SecondApprovedBy = table.Column<string>(type: "text", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_RemoteCommandRecords", command => command.Id));

        migrationBuilder.CreateIndex(
            name: "IX_RemoteCommandRecords_TenantId_WorkspaceId_RequestedAt",
            table: "RemoteCommandRecords",
            columns: new[] { "TenantId", "WorkspaceId", "RequestedAt" });
        migrationBuilder.CreateIndex(
            name: "IX_RemoteCommandRecords_DeviceId_RequestedAt",
            table: "RemoteCommandRecords",
            columns: new[] { "DeviceId", "RequestedAt" });
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropTable(name: "RemoteCommandRecords");
}
