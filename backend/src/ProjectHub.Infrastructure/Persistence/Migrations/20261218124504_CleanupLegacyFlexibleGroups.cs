using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CleanupLegacyFlexibleGroups : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
                INSERT INTO ""EvaluationRequirements"" (
                    ""Id"", ""CollegeId"", ""StageConfigId"", ""FlexibleGroupId"", ""OrderIndex"",
                    ""Title"", ""Description"", ""Instructions"",
                    ""RequirementType"", ""EvaluationMethod"", ""MaxMarks"",
                    ""IsMandatory"", ""BlocksNextStage"", ""ConditionalApplicabilityRule"",
                    ""AllowedFormats"", ""MaxFileSizeBytes"", ""MaxFileCount"",
                    ""AllowFileSubmission"", ""AllowUrlSubmission"", ""AllowTextSubmission"", ""AllowExistingDeliverableRef"",
                    ""ReviewerRole"", ""EvaluatorRole"", ""AssessmentScope"",
                    ""OpeningDateUtc"", ""DeadlineUtc"",
                    ""AllowResubmission"", ""AllowAlternativeSubmission"", ""AllowExemption"",
                    ""CreatedAtUtc"", ""UpdatedAtUtc"", ""CreatedByUserId"", ""IsDeleted"", ""DeletedAtUtc""
                )
                SELECT
                    gen_random_uuid(),
                    g.""CollegeId"",
                    g.""StageConfigId"",
                    NULL,
                    5,
                    'Technical Design Diagrams (DFD / ERD / Pipeline / Circuit)',
                    g.""Description"",
                    NULL,
                    2,
                    1,
                    g.""MaxMarks"",
                    TRUE,
                    TRUE,
                    NULL,
                    '*',
                    20971520,
                    3,
                    TRUE,
                    FALSE,
                    FALSE,
                    FALSE,
                    g.""ReviewerRole"",
                    g.""ReviewerRole"",
                    'Team',
                    NULL,
                    NULL,
                    TRUE,
                    FALSE,
                    FALSE,
                    NOW(),
                    NOW(),
                    NULL,
                    FALSE,
                    NULL
                FROM ""FlexibleRequirementGroups"" g
                WHERE g.""IsDeleted"" = FALSE
                  AND g.""MaxMarks"" > 0
                  AND NOT EXISTS (
                      SELECT 1
                      FROM ""EvaluationRequirements"" r
                      WHERE r.""StageConfigId"" = g.""StageConfigId""
                        AND r.""IsDeleted"" = FALSE
                        AND r.""FlexibleGroupId"" IS NULL
                        AND r.""Title"" = 'Technical Design Diagrams (DFD / ERD / Pipeline / Circuit)'
                  );

                UPDATE ""EvaluationRequirements""
                SET ""IsDeleted"" = TRUE, ""DeletedAtUtc"" = NOW()
                WHERE ""FlexibleGroupId"" IS NOT NULL AND ""IsDeleted"" = FALSE;

                UPDATE ""FlexibleRequirementGroups""
                SET ""IsDeleted"" = TRUE, ""DeletedAtUtc"" = NOW()
                WHERE ""IsDeleted"" = FALSE;
            ");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
