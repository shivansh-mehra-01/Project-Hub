using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddStageScheduleDeliverablesAndIsGraded : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "DeliverablesJson",
                table: "TrackEvaluationPhases",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsGraded",
                table: "TrackEvaluationPhases",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "StartDateUtc",
                table: "TrackEvaluationPhases",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DeliverablesJson",
                table: "TrackEvaluationPhases");

            migrationBuilder.DropColumn(
                name: "IsGraded",
                table: "TrackEvaluationPhases");

            migrationBuilder.DropColumn(
                name: "StartDateUtc",
                table: "TrackEvaluationPhases");
        }
    }
}
