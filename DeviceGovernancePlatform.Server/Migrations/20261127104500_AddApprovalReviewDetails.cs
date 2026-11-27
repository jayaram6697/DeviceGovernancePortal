using DeviceGovernancePlatform.Server.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations;

[DbContext(typeof(DataContext))]
[Migration("20261127104500_AddApprovalReviewDetails")]
public partial class AddApprovalReviewDetails : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTimeOffset>(
            name: "ApprovalRequestedAt",
            table: "DeviceMasterRecords",
            type: "timestamp with time zone",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "EnrollmentSource",
            table: "DeviceMasterRecords",
            type: "text",
            nullable: false,
            defaultValue: "MDM enrollment");

        migrationBuilder.AddColumn<string>(
            name: "FailedSecurityRuleDetails",
            table: "DeviceMasterRecords",
            type: "text",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<string>(
            name: "PolicyVersion",
            table: "DeviceMasterRecords",
            type: "text",
            nullable: false,
            defaultValue: "DG-2026.11");

        migrationBuilder.AddColumn<bool>(
            name: "PossibleDuplicate",
            table: "DeviceMasterRecords",
            type: "boolean",
            nullable: false,
            defaultValue: false);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "ApprovalRequestedAt", table: "DeviceMasterRecords");
        migrationBuilder.DropColumn(name: "EnrollmentSource", table: "DeviceMasterRecords");
        migrationBuilder.DropColumn(name: "FailedSecurityRuleDetails", table: "DeviceMasterRecords");
        migrationBuilder.DropColumn(name: "PolicyVersion", table: "DeviceMasterRecords");
        migrationBuilder.DropColumn(name: "PossibleDuplicate", table: "DeviceMasterRecords");
    }
}
