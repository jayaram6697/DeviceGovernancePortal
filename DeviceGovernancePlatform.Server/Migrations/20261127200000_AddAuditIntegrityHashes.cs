using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127200000_AddAuditIntegrityHashes")]
public partial class AddAuditIntegrityHashes : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "PreviousHash",
            table: "AuditRecords",
            type: "text",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<string>(
            name: "EntryHash",
            table: "AuditRecords",
            type: "text",
            nullable: false,
            defaultValue: "");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "PreviousHash", table: "AuditRecords");
        migrationBuilder.DropColumn(name: "EntryHash", table: "AuditRecords");
    }
}
