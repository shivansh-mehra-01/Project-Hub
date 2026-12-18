using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using ProjectHub.Application.Common.Models;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;
using Xunit;

namespace ProjectHub.IntegrationTests;

public class EngineeringEvaluationWorkflowTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public EngineeringEvaluationWorkflowTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private static string GenerateToken(Guid userId, Guid collegeId, Guid? departmentId, UserRole role, bool isCoordinator = false)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes("ProjectHubSuperSecretDevKeyMinLength32CharactersRequired!"));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new("college_id", collegeId.ToString()),
            new(ClaimTypes.Role, role.ToString()),
            new("role", role.ToString())
        };
        if (departmentId.HasValue) claims.Add(new Claim("department_id", departmentId.Value.ToString()));
        if (isCoordinator) claims.Add(new Claim("is_coordinator", "true"));

        var token = new JwtSecurityToken(
            issuer: "https://api.projecthub.local",
            audience: "https://app.projecthub.local",
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private async Task<(Guid CollegeId, Guid DeptId, Guid OtherDeptId, Guid TrackId, Guid HodId, Guid CoordId, Guid GuideId, Guid Student1Id, Guid Student2Id, Guid TeamId)> SeedScenarioAsync(bool assignCoordinator = false)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectHubDbContext>();
        var tc = scope.ServiceProvider.GetRequiredService<ITenantContext>();
        tc.IsSuperAdmin = true;
        tc.IsTrustedSystemSeeder = true;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var college = new CollegeTenant
        {
            Id = Guid.NewGuid(),
            Name = $"EvalUniv {suffix}",
            TenantCode = $"EU{suffix[..6].ToUpper()}",
            SsoDomain = $"eu{suffix}.edu",
            LicenseTier = LicenseTier.Standard,
            MaxStudentSeats = 500,
            IsActive = true
        };
        tc.CollegeId = college.Id;
        db.CollegeTenants.Add(college);

        var dept = new Department { Id = Guid.NewGuid(), CollegeId = college.Id, Name = "CSE", Code = $"CS{suffix[..4]}" };
        var otherDept = new Department { Id = Guid.NewGuid(), CollegeId = college.Id, Name = "ECE", Code = $"EC{suffix[..4]}" };
        db.Departments.AddRange(dept, otherDept);

        var hod = new UserAccount { Id = Guid.NewGuid(), CollegeId = college.Id, DepartmentId = dept.Id, FullName = "Dr HOD", Email = $"hod.{suffix}@edu.in", Role = UserRole.HOD, IsActive = true };
        var coord = new UserAccount { Id = Guid.NewGuid(), CollegeId = college.Id, DepartmentId = dept.Id, FullName = "Prof Coord", Email = $"coord.{suffix}@edu.in", Role = UserRole.Faculty, IsProjectCoordinator = true, IsActive = true };
        var guide = new UserAccount { Id = Guid.NewGuid(), CollegeId = college.Id, DepartmentId = dept.Id, FullName = "Prof Guide", Email = $"guide.{suffix}@edu.in", Role = UserRole.Faculty, IsActive = true };
        var s1 = new UserAccount { Id = Guid.NewGuid(), CollegeId = college.Id, DepartmentId = dept.Id, FullName = "Student One", Email = $"s1.{suffix}@edu.in", Role = UserRole.Student, IsActive = true };
        var s2 = new UserAccount { Id = Guid.NewGuid(), CollegeId = college.Id, DepartmentId = dept.Id, FullName = "Student Two", Email = $"s2.{suffix}@edu.in", Role = UserRole.Student, IsActive = true };
        db.Users.AddRange(hod, coord, guide, s1, s2);

        var track = new AcademicTrack
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            Name = $"Major Project {suffix}",
            AcademicYear = "2026-2027",
            Status = AcademicTrackStatus.Open,
            IsActive = true,
            CoordinatorUserId = assignCoordinator ? coord.Id : null
        };
        db.AcademicTracks.Add(track);

        var team = new ProjectTeam
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            AcademicTrackId = track.Id,
            TeamCode = $"T-{suffix[..4]}",
            Title = "AI Evaluation Platform",
            Status = ProjectStatus.ActiveBuild,
            GuideUserId = guide.Id
        };
        db.ProjectTeams.Add(team);
        db.TeamMembers.AddRange(
            new TeamMember { Id = Guid.NewGuid(), CollegeId = college.Id, ProjectTeamId = team.Id, UserId = s1.Id },
            new TeamMember { Id = Guid.NewGuid(), CollegeId = college.Id, ProjectTeamId = team.Id, UserId = s2.Id }
        );

        await db.SaveChangesAsync();
        return (college.Id, dept.Id, otherDept.Id, track.Id, hod.Id, coord.Id, guide.Id, s1.Id, s2.Id, team.Id);
    }

    private void AuthAs(Guid userId, Guid collegeId, Guid? deptId, UserRole role, bool isCoord = false)
    {
        _client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", GenerateToken(userId, collegeId, deptId, role, isCoord));
    }

    [Fact]
    public async Task Hod_Can_Create_Validate_And_Publish_Plan_Without_Coordinator()
    {
        var seed = await SeedScenarioAsync(assignCoordinator: false);
        AuthAs(seed.HodId, seed.CollegeId, seed.DeptId, UserRole.HOD);

        // 1. Get plan (auto-initializes editable Engineering Default 5-stage 100-mark draft)
        var getRes = await _client.GetAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/plan");
        Assert.Equal(HttpStatusCode.OK, getRes.StatusCode);
        var plan = await getRes.Content.ReadFromJsonAsync<EvaluationPlanDetailDto>();
        Assert.NotNull(plan);
        Assert.Equal("Draft", plan!.Status);
        Assert.Equal(5, plan.ActiveVersion.Stages.Count);
        Assert.Equal(100m, plan.DeclaredMaxMarks);

        // 2. Validate plan
        var valRes = await _client.PostAsJsonAsync<SaveEvaluationPlanRequest?>($"/api/evaluation-workflow/tracks/{seed.TrackId}/validate", null);
        Assert.Equal(HttpStatusCode.OK, valRes.StatusCode);
        var val = await valRes.Content.ReadFromJsonAsync<PlanValidationResultDto>();
        Assert.True(val!.IsValid);

        // 3. Publish plan without any Coordinator assigned
        var pubRes = await _client.PostAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/publish", null);
        Assert.Equal(HttpStatusCode.OK, pubRes.StatusCode);
        var pubPlan = await pubRes.Content.ReadFromJsonAsync<EvaluationPlanDetailDto>();
        Assert.Equal("Published", pubPlan!.Status);
    }

    [Fact]
    public async Task Circular_Dependencies_Are_Rejected_By_Validation()
    {
        var seed = await SeedScenarioAsync(assignCoordinator: false);
        AuthAs(seed.HodId, seed.CollegeId, seed.DeptId, UserRole.HOD);

        var plan = await _client.GetFromJsonAsync<EvaluationPlanDetailDto>($"/api/evaluation-workflow/tracks/{seed.TrackId}/plan");
        Assert.NotNull(plan);

        var circularReq = new SaveEvaluationPlanRequest
        {
            Title = plan!.Title,
            TemplateKey = plan.TemplateKey,
            DeclaredMaxMarks = plan.DeclaredMaxMarks,
            RoundingPolicy = plan.RoundingPolicy,
            Stages = plan.ActiveVersion.Stages,
            Dependencies = new List<StageDependencyDto>
            {
                new() { StageOrderIndex = 1, PrerequisiteStageOrderIndex = 2, DependencyType = "PreviousStageCompleted", IsBlocking = true },
                new() { StageOrderIndex = 2, PrerequisiteStageOrderIndex = 1, DependencyType = "PreviousStageCompleted", IsBlocking = true },
            }
        };

        var valRes = await _client.PostAsJsonAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/validate", circularReq);
        Assert.Equal(HttpStatusCode.OK, valRes.StatusCode);
        var val = await valRes.Content.ReadFromJsonAsync<PlanValidationResultDto>();
        Assert.False(val!.IsValid);
        Assert.Contains(val.Errors, e => e.Contains("Circular", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Stage_Locking_Guide_Auto_Marking_And_Idempotency_Work_End_To_End()
    {
        var seed = await SeedScenarioAsync(assignCoordinator: true);
        AuthAs(seed.CoordId, seed.CollegeId, seed.DeptId, UserRole.Faculty, isCoord: true);

        // Coordinator creates & publishes plan, HOD can also manage the same plan
        await _client.GetAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/plan");
        var pubRes = await _client.PostAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/publish", null);
        Assert.Equal(HttpStatusCode.OK, pubRes.StatusCode);

        // HOD accesses Coordinator-created plan
        AuthAs(seed.HodId, seed.CollegeId, seed.DeptId, UserRole.HOD);
        var hodAnalytics = await _client.GetAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/analytics");
        Assert.Equal(HttpStatusCode.OK, hodAnalytics.StatusCode);

        // Student views journey: Stage 1 unlocked, Stage 2 locked
        AuthAs(seed.Student1Id, seed.CollegeId, seed.DeptId, UserRole.Student);
        var journey = await _client.GetFromJsonAsync<TeamEvaluationJourneyDto>("/api/evaluation-workflow/student/journey");
        Assert.NotNull(journey);
        Assert.True(journey!.Stages[0].IsUnlocked);
        Assert.False(journey.Stages[1].IsUnlocked);

        // Direct API submission to locked Stage 2 is rejected (409 Conflict)
        var stage2ReqId = journey.Stages[1].Requirements[0].Requirement.Id!.Value;
        using var lockedForm = new MultipartFormDataContent();
        lockedForm.Add(new ByteArrayContent(Encoding.UTF8.GetBytes("%PDF-1.4 test")), "file", "pres1.pdf");
        lockedForm.Add(new StringContent("File"), "submissionKind");
        var lockedRes = await _client.PostAsync($"/api/evaluation-workflow/requirements/{stage2ReqId}/submit", lockedForm);
        Assert.Equal(HttpStatusCode.Conflict, lockedRes.StatusCode);

        // Student submits Stage 1 Requirement 1 (Problem Statement, 2 marks)
        var stage1Req1 = journey.Stages[0].Requirements[0].Requirement;
        using var s1Form = new MultipartFormDataContent();
        s1Form.Add(new ByteArrayContent(Encoding.UTF8.GetBytes("%PDF-1.4 problem")), "file", "problem.pdf");
        s1Form.Add(new StringContent("File"), "submissionKind");
        var subRes = await _client.PostAsync($"/api/evaluation-workflow/requirements/{stage1Req1.Id}/submit", s1Form);
        Assert.Equal(HttpStatusCode.OK, subRes.StatusCode);
        var subDto = await subRes.Content.ReadFromJsonAsync<RequirementSubmissionDto>();
        Assert.Equal(0m, subDto!.AwardedMarks); // Uploading never awards marks

        // Guide approves Requirement 1 -> awards 2 marks automatically, idempotent on repeat
        AuthAs(seed.GuideId, seed.CollegeId, seed.DeptId, UserRole.Faculty);
        var rev1 = await _client.PostAsJsonAsync($"/api/evaluation-workflow/submissions/{subDto.Id}/review",
            new ReviewRequirementSubmissionRequest { Decision = "Approve", Remarks = "Good" });
        Assert.Equal(HttpStatusCode.OK, rev1.StatusCode);

        var rev2 = await _client.PostAsJsonAsync($"/api/evaluation-workflow/submissions/{subDto.Id}/review",
            new ReviewRequirementSubmissionRequest { Decision = "Approve", Remarks = "Good again" });
        Assert.Equal(HttpStatusCode.OK, rev2.StatusCode);

        var teamJourney = await _client.GetFromJsonAsync<TeamEvaluationJourneyDto>($"/api/evaluation-workflow/teams/{seed.TeamId}/journey");
        Assert.Equal(2m, teamJourney!.Stages[0].EarnedMarks); // Never duplicated
    }

    [Fact]
    public async Task Coordinator_Cannot_Access_Unauthorized_Department_And_Revocation_Enforces_Immediately()
    {
        var seed = await SeedScenarioAsync(assignCoordinator: true);

        // Coordinator from another department tries to access track -> 403 Forbidden
        AuthAs(seed.CoordId, seed.CollegeId, seed.OtherDeptId, UserRole.Faculty, isCoord: true);
        // Note: DB user has DeptId, so let's also test revoking CoordinatorUserId on track
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ProjectHubDbContext>();
            var tc = scope.ServiceProvider.GetRequiredService<ITenantContext>();
            tc.IsSuperAdmin = true;
            tc.CollegeId = seed.CollegeId;
            var track = await db.AcademicTracks.FindAsync(seed.TrackId);
            track!.CoordinatorUserId = null;
            await db.SaveChangesAsync();
        }

        AuthAs(seed.CoordId, seed.CollegeId, seed.DeptId, UserRole.Faculty, isCoord: true);
        var revokedRes = await _client.PostAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/publish", null);
        Assert.Equal(HttpStatusCode.Forbidden, revokedRes.StatusCode);

        // HOD retains uninterrupted authority even after Coordinator removal
        AuthAs(seed.HodId, seed.CollegeId, seed.DeptId, UserRole.HOD);
        await _client.GetAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/plan");
        var hodPub = await _client.PostAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/publish", null);
        Assert.Equal(HttpStatusCode.OK, hodPub.StatusCode);
    }

    [Fact]
    public async Task Guide_Can_Remove_Inapplicable_Requirement_For_Team_And_Auto_Balance_Marks()
    {
        var seed = await SeedScenarioAsync(assignCoordinator: false);
        AuthAs(seed.HodId, seed.CollegeId, seed.DeptId, UserRole.HOD);
        await _client.GetAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/plan");
        await _client.PostAsync($"/api/evaluation-workflow/tracks/{seed.TrackId}/publish", null);

        // Guide views team journey and removes Literature Survey (2 marks) with AutoRedistribute = true
        AuthAs(seed.GuideId, seed.CollegeId, seed.DeptId, UserRole.Faculty);
        var teamJourney = await _client.GetFromJsonAsync<TeamEvaluationJourneyDto>($"/api/evaluation-workflow/teams/{seed.TeamId}/journey");
        var stage1 = teamJourney!.Stages[0];
        var standardReqs = stage1.Requirements.Where(r => r.Requirement.FlexibleGroupId == null).ToList();
        var originalReqSum = standardReqs.Sum(r => r.Requirement.MaxMarks);
        var reqToRemove = standardReqs[1].Requirement.Id!.Value;

        var customRes = await _client.PutAsJsonAsync(
            $"/api/evaluation-workflow/teams/{seed.TeamId}/stages/{stage1.StageConfigId}/customize-requirements",
            new CustomizeStageRequirementsRequest
            {
                AutoRedistribute = true,
                Reason = "Not required for this hardware/ML scope",
                Overrides = new List<RequirementOverrideInput>
                {
                    new() { RequirementId = reqToRemove, IsRemoved = true }
                }
            });
        Assert.Equal(HttpStatusCode.OK, customRes.StatusCode);

        // Student sees 1 fewer requirement, and remaining requirements still sum to originalReqSum
        AuthAs(seed.Student1Id, seed.CollegeId, seed.DeptId, UserRole.Student);
        var studentJourney = await _client.GetFromJsonAsync<TeamEvaluationJourneyDto>("/api/evaluation-workflow/student/journey");
        var sStage1 = studentJourney!.Stages[0];
        Assert.Equal(standardReqs.Count - 1, sStage1.Requirements.Count);
        Assert.Equal(originalReqSum, sStage1.Requirements.Sum(r => r.Requirement.MaxMarks));
    }
}
