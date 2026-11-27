using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127230000_AddManagedWorkspaces")]
public partial class AddManagedWorkspaces : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "ManagedWorkspaces",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                Name = table.Column<string>(type: "text", nullable: false),
                Description = table.Column<string>(type: "text", nullable: false),
                IsEnabled = table.Column<bool>(type: "boolean", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table => table.PrimaryKey("PK_ManagedWorkspaces", workspace => new { workspace.TenantId, workspace.Id }));

        migrationBuilder.CreateIndex(
            name: "IX_ManagedWorkspaces_TenantId",
            table: "ManagedWorkspaces",
            column: "TenantId");

        migrationBuilder.CreateIndex(
            name: "IX_ManagedWorkspaces_TenantId_Name",
            table: "ManagedWorkspaces",
            columns: new[] { "TenantId", "Name" },
            unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropTable(name: "ManagedWorkspaces");
}
