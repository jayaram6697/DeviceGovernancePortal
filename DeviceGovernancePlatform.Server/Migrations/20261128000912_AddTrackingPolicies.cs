using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DeviceGovernancePlatform.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddTrackingPolicies : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TrackingPolicies",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    WorkspaceId = table.Column<Guid>(type: "uuid", nullable: false),
                    ActiveWithinHours = table.Column<int>(type: "integer", nullable: false, defaultValue: 24),
                    InactiveAfterDays = table.Column<int>(type: "integer", nullable: false, defaultValue: 7),
                    DormantAfterDays = table.Column<int>(type: "integer", nullable: false, defaultValue: 30),
                    RetentionDays = table.Column<int>(type: "integer", nullable: false, defaultValue: 365),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TrackingPolicies", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TrackingPolicies_TenantId_WorkspaceId",
                table: "TrackingPolicies",
                columns: new[] { "TenantId", "WorkspaceId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TrackingPolicies");
        }
    }
}
