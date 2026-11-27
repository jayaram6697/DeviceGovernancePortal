using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127100000_AddDeviceInventoryFields")]
public partial class AddDeviceInventoryFields : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "Ownership",
            table: "DeviceMasterRecords",
            type: "text",
            nullable: false,
            defaultValue: "Corporate");

        migrationBuilder.AddColumn<string>(
            name: "LastObservedIp",
            table: "DeviceMasterRecords",
            type: "text",
            nullable: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "Ownership", table: "DeviceMasterRecords");
        migrationBuilder.DropColumn(name: "LastObservedIp", table: "DeviceMasterRecords");
    }
}
