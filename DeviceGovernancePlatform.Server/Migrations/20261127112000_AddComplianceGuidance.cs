using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127112000_AddComplianceGuidance")]
public partial class AddComplianceGuidance : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "FailedComplianceRuleIds",
            table: "DeviceMasterRecords",
            type: "text",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<string>(
            name: "ComplianceFixSuggestion",
            table: "DeviceMasterRecords",
            type: "text",
            nullable: false,
            defaultValue: "");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "FailedComplianceRuleIds", table: "DeviceMasterRecords");
        migrationBuilder.DropColumn(name: "ComplianceFixSuggestion", table: "DeviceMasterRecords");
    }
}
