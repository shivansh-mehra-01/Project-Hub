using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectHub.Application.Common.Models;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;
using Xunit;

namespace ProjectHub.IntegrationTests;

public class CrossTenantAndAuthorizationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly CustomWebApplicationFactory _factory;

    public CrossTenantAndAuthorizationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private async Task<string> GetTokenForPersonaAsync(string role)
    {
        var email = role switch
        {
            "SuperAdmin" => "admin@projecthub.in",
            "CollegeAdmin" => "collegeadmin@sistec.ac.in",
            "HOD" => "hod@sistec.ac.in",
            "Faculty" => "faculty@sistec.ac.in",
            "Coordinator" => "coordinator@sistec.ac.in",
            "Student" => "student@sistec.ac.in",
            _ => throw new ArgumentException($"Unknown persona role: {role}")
        };

        var response = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = email,
            Password = "Pass@1234"
        });
        response.EnsureSuccessStatusCode();
        var auth = await response.Content.ReadFromJsonAsync<AuthResponse>();
        return auth!.Token;
    }

    [Fact]
    public async Task PlatformEndpoints_AllowSuperAdmin_BlocksFaculty()
    {
        // 1. SuperAdmin Token
        var superAdminToken = await GetTokenForPersonaAsync("SuperAdmin");
        var authorizedRequest = new HttpRequestMessage(HttpMethod.Get, "/api/platform/tenants");
        authorizedRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", superAdminToken);

        var superAdminResponse = await _client.SendAsync(authorizedRequest);
        Assert.Equal(HttpStatusCode.OK, superAdminResponse.StatusCode);
        var tenants = await superAdminResponse.Content.ReadFromJsonAsync<List<CollegeTenantDto>>();
        Assert.NotNull(tenants);
        Assert.True(tenants.Count >= 3);
        Assert.Contains(tenants, t => t.TenantCode == "SISTEC");
        Assert.Contains(tenants, t => t.TenantCode == "BMSCE");
        Assert.Contains(tenants, t => t.TenantCode == "RVCE");

        // 2. Faculty Token attempting to access SuperAdmin Platform endpoint
        var facultyToken = await GetTokenForPersonaAsync("Faculty");
        var forbiddenRequest = new HttpRequestMessage(HttpMethod.Get, "/api/platform/tenants");
        forbiddenRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", facultyToken);

        var facultyResponse = await _client.SendAsync(forbiddenRequest);
        Assert.Equal(HttpStatusCode.Forbidden, facultyResponse.StatusCode);
    }

    [Fact]
    public async Task CollegeAdminEndpoints_AllowCollegeAdmin_BlocksStudent()
    {
        // 1. CollegeAdmin Token
        var adminToken = await GetTokenForPersonaAsync("CollegeAdmin");
        var adminRequest = new HttpRequestMessage(HttpMethod.Get, "/api/college/overview");
        adminRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var adminResponse = await _client.SendAsync(adminRequest);
        Assert.Equal(HttpStatusCode.OK, adminResponse.StatusCode);
        var overview = await adminResponse.Content.ReadFromJsonAsync<CollegeOverviewDto>();
        Assert.NotNull(overview);
        Assert.Equal(DbInitializer.SistecTenantId, overview.CollegeId);

        // 2. Student Token attempting to access CollegeAdmin overview
        var studentToken = await GetTokenForPersonaAsync("Student");
        var studentRequest = new HttpRequestMessage(HttpMethod.Get, "/api/college/overview");
        studentRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);

        var studentResponse = await _client.SendAsync(studentRequest);
        Assert.Equal(HttpStatusCode.Forbidden, studentResponse.StatusCode);
    }

    [Fact]
    public async Task HodEndpoints_AllowHod_BlocksFaculty()
    {
        // 1. HOD Token
        var hodToken = await GetTokenForPersonaAsync("HOD");
        var hodRequest = new HttpRequestMessage(HttpMethod.Get, "/api/hod/dashboard");
        hodRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", hodToken);

        var hodResponse = await _client.SendAsync(hodRequest);
        Assert.Equal(HttpStatusCode.OK, hodResponse.StatusCode);
        var dashboard = await hodResponse.Content.ReadFromJsonAsync<HodDashboardDto>();
        Assert.NotNull(dashboard);
        Assert.Equal("CSE", dashboard.DepartmentCode);

        // 2. Faculty Token attempting to access HOD dashboard
        var facultyToken = await GetTokenForPersonaAsync("Faculty");
        var facultyRequest = new HttpRequestMessage(HttpMethod.Get, "/api/hod/dashboard");
        facultyRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", facultyToken);

        var facultyResponse = await _client.SendAsync(facultyRequest);
        Assert.Equal(HttpStatusCode.Forbidden, facultyResponse.StatusCode);
    }

    [Fact]
    public async Task CrossTenantIsolation_JwtClaimsEnforced_HeaderSpoofingIgnored()
    {
        // Student Shivansh belongs to SISTec.
        var studentToken = await GetTokenForPersonaAsync("Student");

        // Send request spoofing X-College-Id with BMSCE's Tenant ID
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/student/workspace");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        request.Headers.Add("X-College-Id", DbInitializer.BmsceTenantId.ToString());

        var response = await _client.SendAsync(request);

        // Assert: Must return 200 OK for SISTec workspace (ignoring the spoofed BMSCE header)
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var workspace = await response.Content.ReadFromJsonAsync<StudentWorkspaceDto>();
        Assert.NotNull(workspace);
        Assert.Equal("2026-CS-MIN-01", workspace.TeamCode);
        Assert.Equal(DbInitializer.Team01Id, workspace.TeamId);
        Assert.Equal(4, workspace.Artifacts.Count);
    }

    [Fact]
    public async Task CreateTenant_AutoCreatesCollegeAdminUser_AndReturnsAdminEmail()
    {
        var superAdminToken = await GetTokenForPersonaAsync("SuperAdmin");

        var uniqueCode = "LNCT";
        var uniqueDomain = "lnct.ac.in";

        var createReq = new HttpRequestMessage(HttpMethod.Post, "/api/platform/tenants")
        {
            Content = JsonContent.Create(new CreateTenantRequest
            {
                Name = "Lakshmi Narain College of Technology",
                TenantCode = uniqueCode,
                SsoDomain = uniqueDomain,
                LicenseTier = LicenseTier.Standard,
                MaxStudentSeats = 1500,
                StorageQuotaGb = 50,
                EnforceStrictSso = true,
                PrincipalName = "Dr. Anupam Shukla",
                PrincipalEmail = "principal@lnct.ac.in"
            })
        };
        createReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", superAdminToken);

        var response = await _client.SendAsync(createReq);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<CreateTenantResponse>();
        Assert.NotNull(result);
        Assert.Equal("principal@lnct.ac.in", result.AdminEmail);
        Assert.NotNull(result.Tenant);
        Assert.Equal(uniqueCode, result.Tenant.TenantCode);
        Assert.Equal("principal@lnct.ac.in", result.Tenant.PrincipalEmail);

        // Verify the newly created CollegeAdmin cannot log in with a default demo password before activation
        var loginRes = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "principal@lnct.ac.in",
            Password = "Pass@1234"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, loginRes.StatusCode);
    }

    [Fact]
    public async Task ProvisionAdmin_ForTenant_CreatesOrUpdatesPrincipalAccount()
    {
        var superAdminToken = await GetTokenForPersonaAsync("SuperAdmin");

        // Use BMSCE tenant ID from seed
        var bmsceId = DbInitializer.BmsceTenantId;

        var provisionReq = new HttpRequestMessage(HttpMethod.Post, $"/api/platform/tenants/{bmsceId}/provision-admin")
        {
            Content = JsonContent.Create(new ProvisionAdminRequest
            {
                FullName = "Dr. B.M.S. Principal",
                Email = "principal@bmsce.ac.in"
            })
        };
        provisionReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", superAdminToken);

        var response = await _client.SendAsync(provisionReq);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<ProvisionAdminResponse>();
        Assert.NotNull(result);
        Assert.True(result.Success);
        Assert.Equal("principal@bmsce.ac.in", result.AdminEmail);

        // Verify unactivated principal cannot log in with a default demo password before activation
        var loginRes = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "principal@bmsce.ac.in",
            Password = "Pass@1234"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, loginRes.StatusCode);
    }

    [Fact]
    public async Task CollegeOverview_Returns_ActiveInstitutionalSession_AndDepartmentSummariesWithTrackStatus()
    {
        // Login as CollegeAdmin (Principal)
        var loginRes = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "collegeadmin@sistec.ac.in",
            Password = "Pass@1234"
        });
        Assert.Equal(HttpStatusCode.OK, loginRes.StatusCode);
        var auth = await loginRes.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(auth);

        var req = new HttpRequestMessage(HttpMethod.Get, "/api/college/overview");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);

        var res = await _client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var overview = await res.Content.ReadFromJsonAsync<CollegeOverviewDto>();
        Assert.NotNull(overview);
        Assert.NotNull(overview.ActiveSession);
        Assert.Contains("2026", overview.ActiveSession.Label);
        Assert.NotNull(overview.ActiveSession.ExamCutoffDateUtc);
        Assert.True(overview.ActiveSession.AllowInterdisciplinaryTeams);

        Assert.NotEmpty(overview.DepartmentSummaries);
        var cseDept = overview.DepartmentSummaries.FirstOrDefault(d => d.DepartmentCode == "CSE");
        Assert.NotNull(cseDept);
        Assert.Equal("Active", cseDept.TrackStatus);
        Assert.True(cseDept.ActiveTrackCount >= 1);

        var eceDept = overview.DepartmentSummaries.FirstOrDefault(d => d.DepartmentCode == "ECE");
        if (eceDept != null)
        {
            Assert.Equal("Awaiting HOD Launch", eceDept.TrackStatus);
        }
    }

    [Fact]
    public async Task ConfigureAcademicSession_AllowsCollegeAdmin_ToOpenAndConfigureOverarchingSession()
    {
        // Login as CollegeAdmin
        var loginRes = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            Email = "collegeadmin@sistec.ac.in",
            Password = "Pass@1234"
        });
        Assert.Equal(HttpStatusCode.OK, loginRes.StatusCode);
        var auth = await loginRes.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(auth);

        var cutoff = new DateTime(2028, 5, 31, 23, 59, 59, DateTimeKind.Utc);
        var configReq = new HttpRequestMessage(HttpMethod.Post, "/api/college/sessions")
        {
            Content = JsonContent.Create(new ConfigureAcademicSessionRequest
            {
                AcademicYear = "2027–2028",
                ExamCutoffDateUtc = cutoff,
                AllowInterdisciplinaryTeams = true,
                IsActive = true
            })
        };
        configReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);

        var postRes = await _client.SendAsync(configReq);
        Assert.Equal(HttpStatusCode.OK, postRes.StatusCode);

        var sessionDto = await postRes.Content.ReadFromJsonAsync<AcademicSessionDto>();
        Assert.NotNull(sessionDto);
        Assert.Equal("2027–2028", sessionDto.Label);
        Assert.True(sessionDto.AllowInterdisciplinaryTeams);
        Assert.True(sessionDto.IsActive);

        // Verify GET /api/college/sessions/active returns this configured session
        var getReq = new HttpRequestMessage(HttpMethod.Get, "/api/college/sessions/active");
        getReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);

        var getRes = await _client.SendAsync(getReq);
        Assert.Equal(HttpStatusCode.OK, getRes.StatusCode);
        var activeSession = await getRes.Content.ReadFromJsonAsync<AcademicSessionDto>();
        Assert.NotNull(activeSession);
        Assert.Equal("2027–2028", activeSession.Label);
    }

    [Fact]
    public async Task Coordinator_And_Hod_StudentOnboardingRoutes_AreRemoved()
    {
        foreach (var persona in new[] { "Coordinator", "HOD" })
        {
            var token = await GetTokenForPersonaAsync(persona);

            foreach (var route in new[]
            {
                "/api/coordinator/roster/student",
                "/api/coordinator/students",
                "/api/coordinator/roster/import",
                "/api/coordinator/import-roster"
            })
            {
                var req = new HttpRequestMessage(HttpMethod.Post, route)
                {
                    Content = JsonContent.Create(new { })
                };
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

                var res = await _client.SendAsync(req);
                Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
            }
        }
    }

    [Fact]
    public async Task InspectDatabaseContents_OutputsAllTablesAndRecords()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectHubDbContext>();

        var tenants = await db.CollegeTenants.IgnoreQueryFilters().ToListAsync();
        var depts = await db.Departments.IgnoreQueryFilters().ToListAsync();
        var users = await db.Users.IgnoreQueryFilters().ToListAsync();
        var tracks = await db.AcademicTracks.IgnoreQueryFilters().ToListAsync();
        var teams = await db.ProjectTeams.IgnoreQueryFilters().Include(t => t.Members).ToListAsync();
        var sessions = await db.AcademicSessions.IgnoreQueryFilters().ToListAsync();
        var terms = await db.SemesterTerms.IgnoreQueryFilters().ToListAsync();
        var offerings = await db.SubjectOfferings.IgnoreQueryFilters().ToListAsync();
        var enrollments = await db.StudentAcademicEnrollments.IgnoreQueryFilters().ToListAsync();
        var artifacts = await db.TeamArtifacts.IgnoreQueryFilters().ToListAsync();
        var weeklyLogs = await db.WeeklyLogbooks.IgnoreQueryFilters().ToListAsync();

        Console.WriteLine("\n========================================================");
        Console.WriteLine("           PROJECT HUB DATABASE DUMP                   ");
        Console.WriteLine("========================================================");
        Console.WriteLine($"[1] CollegeTenants: {tenants.Count} records");
        foreach (var t in tenants) Console.WriteLine($"   - [{t.TenantCode}] {t.Name} (Domain: {t.SsoDomain}, Seats: {t.MaxStudentSeats}, Tier: {t.LicenseTier})");

        Console.WriteLine($"\n[2] Departments: {depts.Count} records");
        foreach (var d in depts) Console.WriteLine($"   - [{d.Code}] {d.Name} (Intake: {d.IntakeQuota})");

        Console.WriteLine($"\n[3] UserAccounts: {users.Count} records");
        foreach (var u in users) Console.WriteLine($"   - {u.FullName,-22} | {u.Role,-12} | {u.Email,-26} | USN/Code: {u.EnrollmentOrEmployeeCode,-14} | Active: {u.IsActive}");

        Console.WriteLine($"\n[4] AcademicSessions & Terms: {sessions.Count} sessions, {terms.Count} terms");
        foreach (var s in sessions) Console.WriteLine($"   - Session: {s.Label} (Cutoff: {s.ExamCutoffDateUtc:yyyy-MM-dd}, Interdisciplinary: {s.AllowInterdisciplinaryTeams})");
        foreach (var tm in terms) Console.WriteLine($"   - Term: {tm.SemesterName} (Sem {tm.SemesterNumber}, Parity: {tm.Parity})");

        Console.WriteLine($"\n[5] SubjectOfferings & AcademicTracks: {offerings.Count} offerings, {tracks.Count} tracks");
        foreach (var o in offerings) Console.WriteLine($"   - Subject: [{o.SubjectCode}] {o.SubjectName} (Credits: {o.Credits}, Type: {o.SubjectType})");
        foreach (var tr in tracks) Console.WriteLine($"   - Track: {tr.Name} (Year: {tr.AcademicYear}, Mode: {tr.ParticipationMode})");

        Console.WriteLine($"\n[6] ProjectTeams: {teams.Count} teams");
        foreach (var tm in teams) Console.WriteLine($"   - [{tm.TeamCode}] \"{tm.Title}\" | Status: {tm.Status} | Members: {tm.Members.Count}");

        Console.WriteLine($"\n[7] StudentAcademicEnrollments: {enrollments.Count} enrollments");
        foreach (var en in enrollments) Console.WriteLine($"   - Student ID: {en.StudentUserId} | Batch: {en.AdmissionBatch} | Status: {en.AcademicStatus}");

        Console.WriteLine($"\n[8] TeamArtifacts & WeeklyLogbooks: {artifacts.Count} artifacts, {weeklyLogs.Count} logs");
        foreach (var a in artifacts) Console.WriteLine($"   - Artifact: {a.FileName} ({a.SlotType}, Status: {a.Status}, Size: {a.FileSizeBytes} bytes)");
        foreach (var w in weeklyLogs) Console.WriteLine($"   - Week {w.WeekNumber}: \"{w.AccomplishmentsSummary}\" ({w.HoursLogged} hrs, Verified: {w.IsVerified})");
        Console.WriteLine("========================================================\n");

        Assert.NotEmpty(tenants);
        Assert.NotEmpty(users);
        Assert.NotEmpty(teams);
    }

    [Fact]
    public async Task CollegeAdmin_CannotAccessCoordinatorExportMarksheet_ReturnsForbidden()
    {
        // P0 Security Boundary: College Admin is strictly institutional governor and must NOT access
        // individual student marksheets or viva scores under CoordinatorOrHod policy.
        var adminToken = await GetTokenForPersonaAsync("CollegeAdmin");
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/coordinator/export-marksheet");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var response = await _client.SendAsync(request);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task CollegeAdmin_CannotAccessFacultyEndpoints_ReturnsForbidden()
    {
        // P0 Security Boundary: College Admin is excluded from FacultyOrAbove policy
        // and cannot access faculty action queues or submit evaluations
        var adminToken = await GetTokenForPersonaAsync("CollegeAdmin");
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/faculty/action-queue");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var response = await _client.SendAsync(request);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);

        // Also verify POST /api/faculty/evaluations returns Forbidden
        var evalRequest = new HttpRequestMessage(HttpMethod.Post, "/api/faculty/evaluations")
        {
            Content = JsonContent.Create(new
            {
                ProjectTeamId = Guid.NewGuid(),
                TotalScore = 45m
            })
        };
        evalRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var evalResponse = await _client.SendAsync(evalRequest);
        Assert.Equal(HttpStatusCode.Forbidden, evalResponse.StatusCode);
    }

    [Fact]
    public async Task RemovedAccreditationAndComplianceEndpoints_ReturnNotFound()
    {
        var adminToken = await GetTokenForPersonaAsync("CollegeAdmin");

        foreach (var (method, path) in new[]
        {
            (HttpMethod.Get, "/api/college/accreditation/overview"),
            (HttpMethod.Post, "/api/college/compliance/sign-off"),
            (HttpMethod.Get, "/api/college/compliance/dossier")
        })
        {
            var req = new HttpRequestMessage(method, path);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
            var res = await _client.SendAsync(req);
            Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        }
    }
}
