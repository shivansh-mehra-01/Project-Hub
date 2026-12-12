using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using ProjectHub.Application.Common.Models;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;
using Xunit;

namespace ProjectHub.IntegrationTests;

public class StudentProgressionTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public StudentProgressionTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private static string GenerateToken(Guid userId, Guid collegeId, UserRole role)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes("ProjectHubSuperSecretDevKeyMinLength32CharactersRequired!"));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
            new Claim("sub", userId.ToString()),
            new Claim("user_id", userId.ToString()),
            new Claim("college_id", collegeId.ToString()),
            new Claim(ClaimTypes.Role, role.ToString()),
            new Claim("role", role.ToString())
        };
        var token = new JwtSecurityToken(
            issuer: "https://api.projecthub.local",
            audience: "https://app.projecthub.local",
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: creds);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    [Fact]
    public async Task Progression_IsIdempotentPerSession_PreservesBatch_RespectsDetained_AndRequiresGraduationConfirmation()
    {
        var adminToken = GenerateToken(Guid.NewGuid(), DbInitializer.SistecTenantId, UserRole.CollegeAdmin);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        Guid sem3StudentId, detainedStudentId, finalSemStudentId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ProjectHubDbContext>();
            var tenant = scope.ServiceProvider.GetRequiredService<ProjectHub.Application.Interfaces.ITenantContext>();
            tenant.CollegeId = DbInitializer.SistecTenantId;
            tenant.IsSuperAdmin = true;

            var session = await db.AcademicSessions.FirstAsync(s => s.CollegeId == DbInitializer.SistecTenantId && s.IsActive);
            var program = await db.CoursePrograms.FirstAsync(p => p.CollegeId == DbInitializer.SistecTenantId);

            var sem3 = new SemesterTerm { CollegeId = DbInitializer.SistecTenantId, DepartmentId = DbInitializer.CseDepartmentId, AcademicSessionId = session.Id, SemesterNumber = 3, SemesterName = "Semester 3", Parity = SemesterParity.Odd, IsActive = true };
            var sem8 = new SemesterTerm { CollegeId = DbInitializer.SistecTenantId, DepartmentId = DbInitializer.CseDepartmentId, AcademicSessionId = session.Id, SemesterNumber = 8, SemesterName = "Semester 8", Parity = SemesterParity.Even, IsActive = true };
            await db.SemesterTerms.AddRangeAsync(sem3, sem8);

            var u1 = new UserAccount { CollegeId = DbInitializer.SistecTenantId, DepartmentId = DbInitializer.CseDepartmentId, FullName = "Prog Sem3", Email = $"prog_s3_{Guid.NewGuid():N}@sistec.ac.in", EnrollmentOrEmployeeCode = $"P3-{Guid.NewGuid():N}"[..12], Role = UserRole.Student, IsActive = true };
            var u2 = new UserAccount { CollegeId = DbInitializer.SistecTenantId, DepartmentId = DbInitializer.CseDepartmentId, FullName = "Prog Detained", Email = $"prog_det_{Guid.NewGuid():N}@sistec.ac.in", EnrollmentOrEmployeeCode = $"PD-{Guid.NewGuid():N}"[..12], Role = UserRole.Student, IsActive = true };
            var u3 = new UserAccount { CollegeId = DbInitializer.SistecTenantId, DepartmentId = DbInitializer.CseDepartmentId, FullName = "Prog Sem8", Email = $"prog_s8_{Guid.NewGuid():N}@sistec.ac.in", EnrollmentOrEmployeeCode = $"P8-{Guid.NewGuid():N}"[..12], Role = UserRole.Student, IsActive = true };
            await db.Users.AddRangeAsync(u1, u2, u3);

            await db.StudentAcademicEnrollments.AddRangeAsync(
                new StudentAcademicEnrollment { CollegeId = DbInitializer.SistecTenantId, StudentUserId = u1.Id, CourseProgramId = program.Id, DepartmentId = DbInitializer.CseDepartmentId, CurrentSemesterTermId = sem3.Id, AdmissionBatch = "2024-2028", AcademicStatus = AcademicStatus.Active },
                new StudentAcademicEnrollment { CollegeId = DbInitializer.SistecTenantId, StudentUserId = u2.Id, CourseProgramId = program.Id, DepartmentId = DbInitializer.CseDepartmentId, CurrentSemesterTermId = sem3.Id, AdmissionBatch = "2024-2028", AcademicStatus = AcademicStatus.Detained },
                new StudentAcademicEnrollment { CollegeId = DbInitializer.SistecTenantId, StudentUserId = u3.Id, CourseProgramId = program.Id, DepartmentId = DbInitializer.CseDepartmentId, CurrentSemesterTermId = sem8.Id, AdmissionBatch = "2022-2026", AcademicStatus = AcademicStatus.Active }
            );
            await db.SaveChangesAsync();

            sem3StudentId = u1.Id;
            detainedStudentId = u2.Id;
            finalSemStudentId = u3.Id;
        }

        // 1. Preview
        var previewRes = await _client.PostAsJsonAsync("/api/college/students/progression/preview", new { });
        previewRes.EnsureSuccessStatusCode();
        var preview = await previewRes.Content.ReadFromJsonAsync<StudentProgressionPreviewDto>();
        Assert.NotNull(preview);
        Assert.Contains(preview.Items, i => i.StudentUserId == sem3StudentId && i.Action == "Promote" && i.TargetSemester == 4);
        Assert.Contains(preview.Items, i => i.StudentUserId == detainedStudentId && i.Action == "Exclude");
        Assert.Contains(preview.Items, i => i.StudentUserId == finalSemStudentId && i.Action == "Graduate");

        // 2. Execute Sem 3 -> Sem 4 without ConfirmGraduation -> Sem3 promoted to Sem4, Detained excluded, Sem8 stays Active
        var exec1 = await _client.PostAsJsonAsync("/api/college/students/progression/execute", new StudentProgressionExecuteRequest { ConfirmGraduation = false, FromSemester = 3 });
        exec1.EnsureSuccessStatusCode();
        var res1 = await exec1.Content.ReadFromJsonAsync<StudentProgressionExecuteResultDto>();
        Assert.NotNull(res1);
        Assert.True(res1.PromotedCount >= 1);
        Assert.Equal(0, res1.GraduatedCount);

        // 3. Repeat Execute for FromSemester = 3 in same session -> idempotent, must NOT promote Sem4 -> Sem5
        var exec2 = await _client.PostAsJsonAsync("/api/college/students/progression/execute", new StudentProgressionExecuteRequest { ConfirmGraduation = false, FromSemester = 3 });
        exec2.EnsureSuccessStatusCode();
        var res2 = await exec2.Content.ReadFromJsonAsync<StudentProgressionExecuteResultDto>();
        Assert.NotNull(res2);
        Assert.Equal(0, res2.PromotedCount);

        // 4. Verify directory reflects Sem 4, Year 2, preserved AdmissionBatch "2024-2028"
        var students = await _client.GetFromJsonAsync<List<CollegeStaffDto>>("/api/college/students");
        Assert.NotNull(students);
        var s1 = students.First(s => s.Id == sem3StudentId);
        Assert.Equal(4, s1.CurrentSemester);
        Assert.Equal(2, s1.AcademicYear);
        Assert.Equal("2024-2028", s1.AdmissionBatch);

        var s3 = students.First(s => s.Id == finalSemStudentId);
        Assert.Equal("Active", s3.AcademicStatus);
    }

    [Fact]
    public async Task Progression_Endpoints_AreForbidden_ForNonCollegeAdmin()
    {
        var hodToken = GenerateToken(DbInitializer.HodSharmaUserId, DbInitializer.SistecTenantId, UserRole.HOD);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", hodToken);

        var previewRes = await _client.PostAsJsonAsync("/api/college/students/progression/preview", new { });
        Assert.Equal(HttpStatusCode.Forbidden, previewRes.StatusCode);

        var execRes = await _client.PostAsJsonAsync("/api/college/students/progression/execute", new { });
        Assert.Equal(HttpStatusCode.Forbidden, execRes.StatusCode);
    }
}
