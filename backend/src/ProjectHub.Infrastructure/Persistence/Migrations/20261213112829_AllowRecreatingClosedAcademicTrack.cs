using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AllowRecreatingClosedAcademicTrack : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_AcademicTracks_CollegeId_DepartmentId_AcademicYear_Name",
                table: "AcademicTracks");

            migrationBuilder.CreateIndex(
                name: "IX_AcademicTracks_CollegeId_DepartmentId_AcademicYear_Name",
                table: "AcademicTracks",
                columns: new[] { "CollegeId", "DepartmentId", "AcademicYear", "Name" },
                unique: true,
                filter: "\"IsDeleted\" = false AND \"Status\" <> 'Closed'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_AcademicTracks_CollegeId_DepartmentId_AcademicYear_Name",
                table: "AcademicTracks");

            migrationBuilder.CreateIndex(
                name: "IX_AcademicTracks_CollegeId_DepartmentId_AcademicYear_Name",
                table: "AcademicTracks",
                columns: new[] { "CollegeId", "DepartmentId", "AcademicYear", "Name" },
                unique: true,
                filter: "\"IsDeleted\" = false");
        }
    }
}
