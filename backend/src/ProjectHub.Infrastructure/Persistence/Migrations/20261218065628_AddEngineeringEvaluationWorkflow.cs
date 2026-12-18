using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddEngineeringEvaluationWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "EvaluationAuditLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    DepartmentId = table.Column<Guid>(type: "uuid", nullable: true),
                    AcademicTrackId = table.Column<Guid>(type: "uuid", nullable: true),
                    EvaluationPlanId = table.Column<Guid>(type: "uuid", nullable: true),
                    PlanVersionNumber = table.Column<int>(type: "integer", nullable: true),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: true),
                    StudentUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: true),
                    RequirementId = table.Column<Guid>(type: "uuid", nullable: true),
                    ActionType = table.Column<string>(type: "text", nullable: false),
                    ActingUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ActingRole = table.Column<string>(type: "text", nullable: false),
                    PreviousValueJson = table.Column<string>(type: "text", nullable: true),
                    NewValueJson = table.Column<string>(type: "text", nullable: true),
                    Reason = table.Column<string>(type: "text", nullable: true),
                    TimestampUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationAuditLogs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationPlans",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    DepartmentId = table.Column<Guid>(type: "uuid", nullable: false),
                    AcademicTrackId = table.Column<Guid>(type: "uuid", nullable: false),
                    SemesterTermId = table.Column<Guid>(type: "uuid", nullable: true),
                    Title = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    TemplateKey = table.Column<string>(type: "text", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    CurrentVersionNumber = table.Column<int>(type: "integer", nullable: false),
                    PublishedVersionId = table.Column<Guid>(type: "uuid", nullable: true),
                    DeclaredMaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    RoundingPolicy = table.Column<string>(type: "text", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedByRole = table.Column<string>(type: "text", nullable: false),
                    LastModifiedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    LastModifiedByRole = table.Column<string>(type: "text", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationPlans", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationPlans_AcademicTracks_AcademicTrackId",
                        column: x => x.AcademicTrackId,
                        principalTable: "AcademicTracks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationPlans_Departments_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "Departments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationPlanVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluationPlanId = table.Column<Guid>(type: "uuid", nullable: false),
                    VersionNumber = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    ChangeSummary = table.Column<string>(type: "text", nullable: true),
                    ImpactSummaryJson = table.Column<string>(type: "text", nullable: true),
                    SnapshotJson = table.Column<string>(type: "text", nullable: true),
                    PublishedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    PublishedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    PublishedByRole = table.Column<string>(type: "text", nullable: true),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedByRole = table.Column<string>(type: "text", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationPlanVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationPlanVersions_EvaluationPlans_EvaluationPlanId",
                        column: x => x.EvaluationPlanId,
                        principalTable: "EvaluationPlans",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationStageConfigs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluationPlanVersionId = table.Column<Guid>(type: "uuid", nullable: false),
                    TrackEvaluationPhaseId = table.Column<Guid>(type: "uuid", nullable: true),
                    OrderIndex = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    Instructions = table.Column<string>(type: "text", nullable: true),
                    StageType = table.Column<int>(type: "integer", nullable: false),
                    EvaluatorType = table.Column<int>(type: "integer", nullable: false),
                    ReviewerRole = table.Column<int>(type: "integer", nullable: false),
                    IsGraded = table.Column<bool>(type: "boolean", nullable: false),
                    MaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    AssessmentScope = table.Column<string>(type: "text", nullable: false),
                    ImplementationTargetPct = table.Column<int>(type: "integer", nullable: true),
                    StartDateUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    SubmissionDeadlineUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    EvaluationDateUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    LateSubmissionPolicy = table.Column<int>(type: "integer", nullable: false),
                    AllowResubmission = table.Column<bool>(type: "boolean", nullable: false),
                    AllowReopening = table.Column<bool>(type: "boolean", nullable: false),
                    ExemptionPolicy = table.Column<int>(type: "integer", nullable: false),
                    MultiEvaluatorPolicy = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationStageConfigs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationStageConfigs_EvaluationPlanVersions_EvaluationPla~",
                        column: x => x.EvaluationPlanVersionId,
                        principalTable: "EvaluationPlanVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationScheduleEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    AcademicTrackId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: true),
                    ScheduledDateUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    TimeSlot = table.Column<string>(type: "text", nullable: false),
                    VenueOrMeetingLink = table.Column<string>(type: "text", nullable: false),
                    Instructions = table.Column<string>(type: "text", nullable: true),
                    EvaluationDeadlineUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    AssignedEvaluatorIdsJson = table.Column<string>(type: "text", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedByRole = table.Column<string>(type: "text", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationScheduleEntries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationScheduleEntries_AcademicTracks_AcademicTrackId",
                        column: x => x.AcademicTrackId,
                        principalTable: "AcademicTracks",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationScheduleEntries_EvaluationStageConfigs_StageConfi~",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationScheduleEntries_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationStageRubricCriteria",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    OrderIndex = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    MaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    ScoringType = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationStageRubricCriteria", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationStageRubricCriteria_EvaluationStageConfigs_StageC~",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "FlexibleRequirementGroups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    MaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    MinRequiredSelections = table.Column<int>(type: "integer", nullable: false),
                    MaxAllowedSelections = table.Column<int>(type: "integer", nullable: false),
                    MarksPerArtifact = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    AvailableOptionsJson = table.Column<string>(type: "text", nullable: false),
                    AllowCustomArtifacts = table.Column<bool>(type: "boolean", nullable: false),
                    AllowAlternatives = table.Column<bool>(type: "boolean", nullable: false),
                    AllowExemptions = table.Column<bool>(type: "boolean", nullable: false),
                    RequireSelectionApproval = table.Column<bool>(type: "boolean", nullable: false),
                    BlocksNextStage = table.Column<bool>(type: "boolean", nullable: false),
                    ReviewerRole = table.Column<int>(type: "integer", nullable: false),
                    EvaluationMethod = table.Column<int>(type: "integer", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FlexibleRequirementGroups", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FlexibleRequirementGroups_EvaluationStageConfigs_StageConfi~",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "StageDependencies",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluationPlanVersionId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    DependencyType = table.Column<int>(type: "integer", nullable: false),
                    PrerequisiteStageConfigId = table.Column<Guid>(type: "uuid", nullable: true),
                    PrerequisiteRequirementId = table.Column<Guid>(type: "uuid", nullable: true),
                    PrerequisiteGroupId = table.Column<Guid>(type: "uuid", nullable: true),
                    MinimumMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: true),
                    UnlockDateUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    IsBlocking = table.Column<bool>(type: "boolean", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StageDependencies", x => x.Id);
                    table.ForeignKey(
                        name: "FK_StageDependencies_EvaluationPlanVersions_EvaluationPlanVers~",
                        column: x => x.EvaluationPlanVersionId,
                        principalTable: "EvaluationPlanVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_StageDependencies_EvaluationStageConfigs_StageConfigId",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TeamStageProgresses",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluationPlanVersionId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    IsUnlocked = table.Column<bool>(type: "boolean", nullable: false),
                    LockReasonsJson = table.Column<string>(type: "text", nullable: false),
                    OriginalMaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    ApplicableMaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    EarnedMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    NormalizedMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    FinalMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    MarksStatus = table.Column<int>(type: "integer", nullable: false),
                    UnlockedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    EvaluatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    FinalizedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    PublishedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ReopenedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    DownstreamReviewFlagged = table.Column<bool>(type: "boolean", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamStageProgresses", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamStageProgresses_EvaluationStageConfigs_StageConfigId",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamStageProgresses_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "TeamStageEvaluationRecords",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    RubricCriterionId = table.Column<Guid>(type: "uuid", nullable: true),
                    StudentUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    EvaluatorUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    EvaluatorRole = table.Column<string>(type: "text", nullable: false),
                    Score = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    MaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    Remarks = table.Column<string>(type: "text", nullable: true),
                    MarksStatus = table.Column<int>(type: "integer", nullable: false),
                    EvaluatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    FinalizedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    FinalizedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamStageEvaluationRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamStageEvaluationRecords_EvaluationStageConfigs_StageConf~",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamStageEvaluationRecords_EvaluationStageRubricCriteria_Ru~",
                        column: x => x.RubricCriterionId,
                        principalTable: "EvaluationStageRubricCriteria",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamStageEvaluationRecords_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamStageEvaluationRecords_UserAccounts_EvaluatorUserId",
                        column: x => x.EvaluatorUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamStageEvaluationRecords_UserAccounts_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationRequirements",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    FlexibleGroupId = table.Column<Guid>(type: "uuid", nullable: true),
                    OrderIndex = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    Instructions = table.Column<string>(type: "text", nullable: true),
                    RequirementType = table.Column<int>(type: "integer", nullable: false),
                    EvaluationMethod = table.Column<int>(type: "integer", nullable: false),
                    MaxMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    IsMandatory = table.Column<bool>(type: "boolean", nullable: false),
                    BlocksNextStage = table.Column<bool>(type: "boolean", nullable: false),
                    ConditionalApplicabilityRule = table.Column<string>(type: "text", nullable: true),
                    AllowedFormats = table.Column<string>(type: "text", nullable: false),
                    MaxFileSizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    MaxFileCount = table.Column<int>(type: "integer", nullable: false),
                    AllowFileSubmission = table.Column<bool>(type: "boolean", nullable: false),
                    AllowUrlSubmission = table.Column<bool>(type: "boolean", nullable: false),
                    AllowTextSubmission = table.Column<bool>(type: "boolean", nullable: false),
                    AllowExistingDeliverableRef = table.Column<bool>(type: "boolean", nullable: false),
                    ReviewerRole = table.Column<int>(type: "integer", nullable: false),
                    EvaluatorRole = table.Column<int>(type: "integer", nullable: false),
                    AssessmentScope = table.Column<string>(type: "text", nullable: false),
                    OpeningDateUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    DeadlineUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    AllowResubmission = table.Column<bool>(type: "boolean", nullable: false),
                    AllowAlternativeSubmission = table.Column<bool>(type: "boolean", nullable: false),
                    AllowExemption = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationRequirements", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationRequirements_EvaluationStageConfigs_StageConfigId",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_EvaluationRequirements_FlexibleRequirementGroups_FlexibleGr~",
                        column: x => x.FlexibleGroupId,
                        principalTable: "FlexibleRequirementGroups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "TeamArtifactSelections",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    FlexibleGroupId = table.Column<Guid>(type: "uuid", nullable: false),
                    ArtifactKey = table.Column<string>(type: "text", nullable: false),
                    ArtifactLabel = table.Column<string>(type: "text", nullable: false),
                    IsCustom = table.Column<bool>(type: "boolean", nullable: false),
                    Justification = table.Column<string>(type: "text", nullable: true),
                    ApprovalStatus = table.Column<int>(type: "integer", nullable: false),
                    ReviewedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    ReviewedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ReviewerRemarks = table.Column<string>(type: "text", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamArtifactSelections", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamArtifactSelections_FlexibleRequirementGroups_FlexibleGr~",
                        column: x => x.FlexibleGroupId,
                        principalTable: "FlexibleRequirementGroups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_TeamArtifactSelections_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EvaluationAdjustmentRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequirementId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestType = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    Reason = table.Column<string>(type: "text", nullable: false),
                    Justification = table.Column<string>(type: "text", nullable: false),
                    ProposedAlternativeTitle = table.Column<string>(type: "text", nullable: true),
                    ProposedAlternativeDescription = table.Column<string>(type: "text", nullable: true),
                    SupportingEvidenceStorageKey = table.Column<string>(type: "text", nullable: true),
                    SupportingEvidenceFileName = table.Column<string>(type: "text", nullable: true),
                    RequiresAdminApproval = table.Column<bool>(type: "boolean", nullable: false),
                    RequestedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequestedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    GuideReviewedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    GuideReviewedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    GuideRemarks = table.Column<string>(type: "text", nullable: true),
                    AdminReviewedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    AdminReviewedByRole = table.Column<string>(type: "text", nullable: true),
                    AdminReviewedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    AdminRemarks = table.Column<string>(type: "text", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EvaluationAdjustmentRequests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_EvaluationAdjustmentRequests_EvaluationRequirements_Require~",
                        column: x => x.RequirementId,
                        principalTable: "EvaluationRequirements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationAdjustmentRequests_EvaluationStageConfigs_StageCo~",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationAdjustmentRequests_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EvaluationAdjustmentRequests_UserAccounts_RequestedByUserId",
                        column: x => x.RequestedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RequirementSubmissions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProjectTeamId = table.Column<Guid>(type: "uuid", nullable: false),
                    StageConfigId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequirementId = table.Column<Guid>(type: "uuid", nullable: false),
                    ArtifactSelectionId = table.Column<Guid>(type: "uuid", nullable: true),
                    CurrentVersionNumber = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    AwardedMarks = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                    MarksAwardedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    MarksAwardedByApprovalId = table.Column<Guid>(type: "uuid", nullable: true),
                    SubmittedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    SubmittedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ReviewedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    ReviewedByRole = table.Column<string>(type: "text", nullable: true),
                    ReviewedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ReviewerRemarks = table.Column<string>(type: "text", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RequirementSubmissions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RequirementSubmissions_EvaluationRequirements_RequirementId",
                        column: x => x.RequirementId,
                        principalTable: "EvaluationRequirements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RequirementSubmissions_EvaluationStageConfigs_StageConfigId",
                        column: x => x.StageConfigId,
                        principalTable: "EvaluationStageConfigs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RequirementSubmissions_ProjectTeams_ProjectTeamId",
                        column: x => x.ProjectTeamId,
                        principalTable: "ProjectTeams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RequirementSubmissions_UserAccounts_ReviewedByUserId",
                        column: x => x.ReviewedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RequirementSubmissions_UserAccounts_SubmittedByUserId",
                        column: x => x.SubmittedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RequirementSubmissionVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CollegeId = table.Column<Guid>(type: "uuid", nullable: false),
                    RequirementSubmissionId = table.Column<Guid>(type: "uuid", nullable: false),
                    VersionNumber = table.Column<int>(type: "integer", nullable: false),
                    SubmissionKind = table.Column<string>(type: "text", nullable: false),
                    StorageKey = table.Column<string>(type: "text", nullable: true),
                    FileName = table.Column<string>(type: "text", nullable: true),
                    ContentType = table.Column<string>(type: "text", nullable: true),
                    FileSizeBytes = table.Column<long>(type: "bigint", nullable: true),
                    ExternalUrl = table.Column<string>(type: "text", nullable: true),
                    TextContent = table.Column<string>(type: "text", nullable: true),
                    ReferencedDeliverableId = table.Column<Guid>(type: "uuid", nullable: true),
                    SubmittedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    SubmittedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Notes = table.Column<string>(type: "text", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false),
                    DeletedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RequirementSubmissionVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RequirementSubmissionVersions_RequirementSubmissions_Requir~",
                        column: x => x.RequirementSubmissionId,
                        principalTable: "RequirementSubmissions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_RequirementSubmissionVersions_UserAccounts_SubmittedByUserId",
                        column: x => x.SubmittedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationAdjustmentRequests_ProjectTeamId_RequirementId_St~",
                table: "EvaluationAdjustmentRequests",
                columns: new[] { "ProjectTeamId", "RequirementId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationAdjustmentRequests_RequestedByUserId",
                table: "EvaluationAdjustmentRequests",
                column: "RequestedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationAdjustmentRequests_RequirementId",
                table: "EvaluationAdjustmentRequests",
                column: "RequirementId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationAdjustmentRequests_StageConfigId",
                table: "EvaluationAdjustmentRequests",
                column: "StageConfigId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationAuditLogs_CollegeId_AcademicTrackId_TimestampUtc",
                table: "EvaluationAuditLogs",
                columns: new[] { "CollegeId", "AcademicTrackId", "TimestampUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationAuditLogs_CollegeId_ProjectTeamId_TimestampUtc",
                table: "EvaluationAuditLogs",
                columns: new[] { "CollegeId", "ProjectTeamId", "TimestampUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationPlans_AcademicTrackId",
                table: "EvaluationPlans",
                column: "AcademicTrackId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationPlans_CollegeId_AcademicTrackId",
                table: "EvaluationPlans",
                columns: new[] { "CollegeId", "AcademicTrackId" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationPlans_CollegeId_DepartmentId",
                table: "EvaluationPlans",
                columns: new[] { "CollegeId", "DepartmentId" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationPlans_DepartmentId",
                table: "EvaluationPlans",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationPlanVersions_EvaluationPlanId_VersionNumber",
                table: "EvaluationPlanVersions",
                columns: new[] { "EvaluationPlanId", "VersionNumber" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationRequirements_FlexibleGroupId",
                table: "EvaluationRequirements",
                column: "FlexibleGroupId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationRequirements_StageConfigId_OrderIndex",
                table: "EvaluationRequirements",
                columns: new[] { "StageConfigId", "OrderIndex" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationScheduleEntries_AcademicTrackId",
                table: "EvaluationScheduleEntries",
                column: "AcademicTrackId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationScheduleEntries_CollegeId_AcademicTrackId_StageCo~",
                table: "EvaluationScheduleEntries",
                columns: new[] { "CollegeId", "AcademicTrackId", "StageConfigId" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationScheduleEntries_ProjectTeamId",
                table: "EvaluationScheduleEntries",
                column: "ProjectTeamId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationScheduleEntries_StageConfigId",
                table: "EvaluationScheduleEntries",
                column: "StageConfigId");

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationStageConfigs_EvaluationPlanVersionId_OrderIndex",
                table: "EvaluationStageConfigs",
                columns: new[] { "EvaluationPlanVersionId", "OrderIndex" });

            migrationBuilder.CreateIndex(
                name: "IX_EvaluationStageRubricCriteria_StageConfigId_OrderIndex",
                table: "EvaluationStageRubricCriteria",
                columns: new[] { "StageConfigId", "OrderIndex" });

            migrationBuilder.CreateIndex(
                name: "IX_FlexibleRequirementGroups_StageConfigId",
                table: "FlexibleRequirementGroups",
                column: "StageConfigId");

            migrationBuilder.CreateIndex(
                name: "IX_RequirementSubmissions_ProjectTeamId_RequirementId_Artifact~",
                table: "RequirementSubmissions",
                columns: new[] { "ProjectTeamId", "RequirementId", "ArtifactSelectionId" });

            migrationBuilder.CreateIndex(
                name: "IX_RequirementSubmissions_RequirementId",
                table: "RequirementSubmissions",
                column: "RequirementId");

            migrationBuilder.CreateIndex(
                name: "IX_RequirementSubmissions_ReviewedByUserId",
                table: "RequirementSubmissions",
                column: "ReviewedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_RequirementSubmissions_StageConfigId",
                table: "RequirementSubmissions",
                column: "StageConfigId");

            migrationBuilder.CreateIndex(
                name: "IX_RequirementSubmissions_SubmittedByUserId",
                table: "RequirementSubmissions",
                column: "SubmittedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_RequirementSubmissionVersions_RequirementSubmissionId_Versi~",
                table: "RequirementSubmissionVersions",
                columns: new[] { "RequirementSubmissionId", "VersionNumber" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_RequirementSubmissionVersions_SubmittedByUserId",
                table: "RequirementSubmissionVersions",
                column: "SubmittedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_StageDependencies_EvaluationPlanVersionId_StageConfigId",
                table: "StageDependencies",
                columns: new[] { "EvaluationPlanVersionId", "StageConfigId" });

            migrationBuilder.CreateIndex(
                name: "IX_StageDependencies_StageConfigId",
                table: "StageDependencies",
                column: "StageConfigId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamArtifactSelections_FlexibleGroupId",
                table: "TeamArtifactSelections",
                column: "FlexibleGroupId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamArtifactSelections_ProjectTeamId_FlexibleGroupId_Artifa~",
                table: "TeamArtifactSelections",
                columns: new[] { "ProjectTeamId", "FlexibleGroupId", "ArtifactKey" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStageEvaluationRecords_EvaluatorUserId",
                table: "TeamStageEvaluationRecords",
                column: "EvaluatorUserId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStageEvaluationRecords_ProjectTeamId_StageConfigId_Rubr~",
                table: "TeamStageEvaluationRecords",
                columns: new[] { "ProjectTeamId", "StageConfigId", "RubricCriterionId", "StudentUserId", "EvaluatorUserId" });

            migrationBuilder.CreateIndex(
                name: "IX_TeamStageEvaluationRecords_RubricCriterionId",
                table: "TeamStageEvaluationRecords",
                column: "RubricCriterionId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStageEvaluationRecords_StageConfigId",
                table: "TeamStageEvaluationRecords",
                column: "StageConfigId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStageEvaluationRecords_StudentUserId",
                table: "TeamStageEvaluationRecords",
                column: "StudentUserId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStageProgresses_ProjectTeamId_StageConfigId",
                table: "TeamStageProgresses",
                columns: new[] { "ProjectTeamId", "StageConfigId" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStageProgresses_StageConfigId",
                table: "TeamStageProgresses",
                column: "StageConfigId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EvaluationAdjustmentRequests");

            migrationBuilder.DropTable(
                name: "EvaluationAuditLogs");

            migrationBuilder.DropTable(
                name: "EvaluationScheduleEntries");

            migrationBuilder.DropTable(
                name: "RequirementSubmissionVersions");

            migrationBuilder.DropTable(
                name: "StageDependencies");

            migrationBuilder.DropTable(
                name: "TeamArtifactSelections");

            migrationBuilder.DropTable(
                name: "TeamStageEvaluationRecords");

            migrationBuilder.DropTable(
                name: "TeamStageProgresses");

            migrationBuilder.DropTable(
                name: "RequirementSubmissions");

            migrationBuilder.DropTable(
                name: "EvaluationStageRubricCriteria");

            migrationBuilder.DropTable(
                name: "EvaluationRequirements");

            migrationBuilder.DropTable(
                name: "FlexibleRequirementGroups");

            migrationBuilder.DropTable(
                name: "EvaluationStageConfigs");

            migrationBuilder.DropTable(
                name: "EvaluationPlanVersions");

            migrationBuilder.DropTable(
                name: "EvaluationPlans");
        }
    }
}
