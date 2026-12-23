using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class RemoveLegacyEvaluationSystemB : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EvaluationRubricCriteria");

            migrationBuilder.DropTable(
                name: "TeamPhaseScores");

            migrationBuilder.DropTable(
                name: "TeamPhaseSubmissions");

            migrationBuilder.DropTable(
                name: "EvaluationRubrics");

            migrationBuilder.DropTable(
                name: "TrackEvaluationCriteria");

            migrationBuilder.DropTable(
                name: "TrackEvaluationPhases");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "EvaluationRubrics",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    AcademicTrackId = table.Column<Guid>(type: "uuid", nullable: false),
                    DepartmentId = table.Column<Guid>(type: "uuid", nullable: false),
                    CheckpointType = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    TotalMaxMarks = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationRubrics", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationRubrics_AcademicTracks_AcademicTrackId",
                        column: x => x.AcademicTrackId,
                        principalTable: "AcademicTracks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationRubrics_Departments_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "Departments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "TrackEvaluationPhases",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    AcademicTrackId = table.Column<Guid>(type: "uuid", nullable: false),
                    AllowedFileTypes = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    DeliverableLabel = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    DeliverablesJson = table.Column<string>(type: "text", nullable: true),
                    DueDateUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    EvaluatorType = table.Column<int>(type: "integer", nullable: false),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    IsGraded = table.Column<bool>(type: "boolean", nullable: false),
                    Name = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    OrderIndex = table.Column<int>(type: "integer", nullable: false),
                    RequiresDeliverable = table.Column<bool>(type: "boolean", nullable: false),
                    StartDateUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TrackEvaluationPhases", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TrackEvaluationPhases_AcademicTracks_AcademicTrackId",
                        column: x => x.AcademicTrackId,
                        principalTable: "AcademicTracks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationRubricCriteria",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluationRubricId = table.Column<Guid>(type: "uuid", nullable: false),
                    BloomTaxonomyLevel = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    CriterionCode = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    Description = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    DisplayOrder = table.Column<int>(type: "integer", nullable: false),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    MaxMarks = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    WeightPercentage = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationRubricCriteria", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationRubricCriteria_EvaluationRubrics_EvaluationRubric~",
                        column: x => x.EvaluationRubricId,
                        principalTable: "EvaluationRubrics",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TeamPhaseSubmissions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PhaseId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReviewedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    SubmittedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    ContentType = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    FileName = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    FileSizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    LinksJson = table.Column<string>(type: "text", nullable: true),
                    ReviewedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ReviewerRemarks = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    StorageKey = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    SubmittedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamPhaseSubmissions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamPhaseSubmissions_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TeamPhaseSubmissions_TrackEvaluationPhases_PhaseId",
                        column: x => x.PhaseId,
                        principalTable: "TrackEvaluationPhases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TeamPhaseSubmissions_UserAccounts_ReviewedByUserId",
                        column: x => x.ReviewedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamPhaseSubmissions_UserAccounts_SubmittedByUserId",
                        column: x => x.SubmittedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "TrackEvaluationCriteria",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    PhaseId = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    MaxMarks = table.Column<decimal>(type: "numeric(6,2)", precision: 6, scale: 2, nullable: false),
                    OrderIndex = table.Column<int>(type: "integer", nullable: false),
                    ScoringType = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TrackEvaluationCriteria", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TrackEvaluationCriteria_TrackEvaluationPhases_PhaseId",
                        column: x => x.PhaseId,
                        principalTable: "TrackEvaluationPhases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TeamPhaseScores",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CriterionId = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluatorUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    PhaseId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    StudentUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    IsLocked = table.Column<bool>(type: "boolean", nullable: false),
                    Remarks = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    Score = table.Column<decimal>(type: "numeric(6,2)", precision: 6, scale: 2, nullable: false),
                    SubmittedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamPhaseScores", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamPhaseScores_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TeamPhaseScores_TrackEvaluationCriteria_CriterionId",
                        column: x => x.CriterionId,
                        principalTable: "TrackEvaluationCriteria",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TeamPhaseScores_TrackEvaluationPhases_PhaseId",
                        column: x => x.PhaseId,
                        principalTable: "TrackEvaluationPhases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TeamPhaseScores_UserAccounts_EvaluatorUserId",
                        column: x => x.EvaluatorUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamPhaseScores_UserAccounts_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationRubricCriteria_CollegeId_EvaluationRubricId",
                table: "EvaluationRubricCriteria",
                columns: new[] { "CollegeId", "EvaluationRubricId" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationRubricCriteria_EvaluationRubricId",
                table: "EvaluationRubricCriteria",
                column: "EvaluationRubricId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationRubrics_AcademicTrackId",
                table: "EvaluationRubrics",
                column: "AcademicTrackId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationRubrics_CollegeId_DepartmentId_AcademicTrackId_Ch~",
                table: "EvaluationRubrics",
                columns: new[] { "CollegeId", "DepartmentId", "AcademicTrackId", "CheckpointType" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationRubrics_DepartmentId",
                table: "EvaluationRubrics",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseScores_CollegeId_ProjectTeamId_PhaseId_CriterionId~",
                table: "TeamPhaseScores",
                columns: new[] { "CollegeId", "ProjectTeamId", "PhaseId", "CriterionId", "StudentUserId" });

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseScores_CriterionId",
                table: "TeamPhaseScores",
                column: "CriterionId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseScores_EvaluatorUserId",
                table: "TeamPhaseScores",
                column: "EvaluatorUserId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseScores_PhaseId",
                table: "TeamPhaseScores",
                column: "PhaseId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseScores_ProjectTeamId",
                table: "TeamPhaseScores",
                column: "ProjectTeamId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseScores_StudentUserId",
                table: "TeamPhaseScores",
                column: "StudentUserId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseSubmissions_CollegeId_ProjectTeamId_PhaseId",
                table: "TeamPhaseSubmissions",
                columns: new[] { "CollegeId", "ProjectTeamId", "PhaseId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseSubmissions_PhaseId",
                table: "TeamPhaseSubmissions",
                column: "PhaseId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseSubmissions_ProjectTeamId",
                table: "TeamPhaseSubmissions",
                column: "ProjectTeamId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseSubmissions_ReviewedByUserId",
                table: "TeamPhaseSubmissions",
                column: "ReviewedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamPhaseSubmissions_SubmittedByUserId",
                table: "TeamPhaseSubmissions",
                column: "SubmittedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_TrackEvaluationCriteria_CollegeId_PhaseId_OrderIndex",
                table: "TrackEvaluationCriteria",
                columns: new[] { "CollegeId", "PhaseId", "OrderIndex" });

            migrationBuilder.CreateIndex(
                name: "IX_TrackEvaluationCriteria_PhaseId",
                table: "TrackEvaluationCriteria",
                column: "PhaseId");

            migrationBuilder.CreateIndex(
                name: "IX_TrackEvaluationPhases_AcademicTrackId",
                table: "TrackEvaluationPhases",
                column: "AcademicTrackId");

            migrationBuilder.CreateIndex(
                name: "IX_TrackEvaluationPhases_CollegeId_AcademicTrackId_OrderIndex",
                table: "TrackEvaluationPhases",
                columns: new[] { "CollegeId", "AcademicTrackId", "OrderIndex" });
        }
    }
}
