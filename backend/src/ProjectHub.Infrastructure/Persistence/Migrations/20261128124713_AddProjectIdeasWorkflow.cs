using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddProjectIdeasWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ProjectIdeaId",
                table: "ProjectTeams",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ProjectIdeas",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    DepartmentId = table.Column<Guid>(type: "uuid", nullable: false),
                    AcademicTrackId = table.Column<Guid>(type: "uuid", nullable: false),
                    Title = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Abstract = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    DomainTag = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    SdgCode = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    RequiredSkillsCsv = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    Source = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    Status = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    SubmittedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReviewedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    ReviewedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ReviewRemarks = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    ClaimedByTeamId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProjectIdeas", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ProjectIdeas_AcademicTracks_AcademicTrackId",
                        column: x => x.AcademicTrackId,
                        principalTable: "AcademicTracks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProjectIdeas_CollegeTenants_CollegeId",
                        column: x => x.CollegeId,
                        principalTable: "CollegeTenants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProjectIdeas_Departments_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "Departments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProjectIdeas_UserAccounts_ReviewedByUserId",
                        column: x => x.ReviewedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProjectIdeas_UserAccounts_SubmittedByUserId",
                        column: x => x.SubmittedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ProjectTeams_ProjectIdeaId",
                table: "ProjectTeams",
                column: "ProjectIdeaId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ProjectIdeas_AcademicTrackId",
                table: "ProjectIdeas",
                column: "AcademicTrackId");

            migrationBuilder.CreateIndex(
                name: "IX_ProjectIdeas_CollegeId_DepartmentId_AcademicTrackId_Status",
                table: "ProjectIdeas",
                columns: new[] { "CollegeId", "DepartmentId", "AcademicTrackId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_ProjectIdeas_CollegeId_SubmittedByUserId",
                table: "ProjectIdeas",
                columns: new[] { "CollegeId", "SubmittedByUserId" });

            migrationBuilder.CreateIndex(
                name: "IX_ProjectIdeas_DepartmentId",
                table: "ProjectIdeas",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_ProjectIdeas_ReviewedByUserId",
                table: "ProjectIdeas",
                column: "ReviewedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_ProjectIdeas_SubmittedByUserId",
                table: "ProjectIdeas",
                column: "SubmittedByUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_ProjectTeams_ProjectIdeas_ProjectIdeaId",
                table: "ProjectTeams",
                column: "ProjectIdeaId",
                principalTable: "ProjectIdeas",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ProjectTeams_ProjectIdeas_ProjectIdeaId",
                table: "ProjectTeams");

            migrationBuilder.DropTable(
                name: "ProjectIdeas");

            migrationBuilder.DropIndex(
                name: "IX_ProjectTeams_ProjectIdeaId",
                table: "ProjectTeams");

            migrationBuilder.DropColumn(
                name: "ProjectIdeaId",
                table: "ProjectTeams");
        }
    }
}
