using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddEvalSubmissionSlots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_EvalSubmissions_CollegeId_StageId_TeamId",
                table: "EvalSubmissions");

            migrationBuilder.DropColumn(
                name: "SubmissionType",
                table: "EvalStages");

            migrationBuilder.AddColumn<Guid>(
                name: "SubmissionSlotId",
                table: "EvalSubmissions",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "EvalSubmissionSlots",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageId = table.Column<Guid>(type: "uuid", nullable: false),
                    Label = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    SlotType = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    OrderIndex = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvalSubmissionSlots", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvalSubmissionSlots_EvalStages_StageId",
                        column: x => x.StageId,
                        principalTable: "EvalStages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_EvalSubmissions_CollegeId_StageId_TeamId_SubmissionSlotId",
                table: "EvalSubmissions",
                columns: new[] { "CollegeId", "StageId", "TeamId", "SubmissionSlotId" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_EvalSubmissionSlots_CollegeId_StageId_OrderIndex",
                table: "EvalSubmissionSlots",
                columns: new[] { "CollegeId", "StageId", "OrderIndex" });

            migrationBuilder.CreateIndex(
                name: "IX_EvalSubmissionSlots_StageId",
                table: "EvalSubmissionSlots",
                column: "StageId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EvalSubmissionSlots");

            migrationBuilder.DropIndex(
                name: "IX_EvalSubmissions_CollegeId_StageId_TeamId_SubmissionSlotId",
                table: "EvalSubmissions");

            migrationBuilder.DropColumn(
                name: "SubmissionSlotId",
                table: "EvalSubmissions");

            migrationBuilder.AddColumn<string>(
                name: "SubmissionType",
                table: "EvalStages",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_EvalSubmissions_CollegeId_StageId_TeamId",
                table: "EvalSubmissions",
                columns: new[] { "CollegeId", "StageId", "TeamId" },
                unique: true,
                filter: "\"IsDeleted\" = false");
        }
    }
}
