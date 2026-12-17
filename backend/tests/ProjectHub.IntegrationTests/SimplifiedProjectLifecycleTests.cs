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

public class SimplifiedProjectLifecycleTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public SimplifiedProjectLifecycleTests(CustomWebApplicationFactory factory)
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
        if (departmentId.HasValue)
        {
            claims.Add(new Claim("department_id", departmentId.Value.ToString()));
        }
        if (isCoordinator)
        {
            claims.Add(new Claim("is_coordinator", "true"));
        }

        var token = new JwtSecurityToken(
            issuer: "https://api.projecthub.local",
            audience: "https://app.projecthub.local",
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private async Task<(Guid CollegeId, Guid DeptId, Guid TrackId, Guid CoordinatorId, Guid Lead1Id, Guid Peer1Id, Guid Lead2Id)> SeedAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectHubDbContext>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();
        tenantContext.IsSuperAdmin = true;
        tenantContext.IsTrustedSystemSeeder = true;

        var suffix = Guid.NewGuid().ToString("N")[..8];
        var college = new CollegeTenant
        {
            Id = Guid.NewGuid(),
            Name = $"SimpleFlow {suffix}",
            TenantCode = $"SF{suffix[..6].ToUpper()}",
            SsoDomain = $"sf{suffix}.edu",
            LicenseTier = LicenseTier.Standard,
            MaxStudentSeats = 500,
            IsActive = true
        };
        tenantContext.CollegeId = college.Id;
        db.CollegeTenants.Add(college);

        var program = new CourseProgram
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            Name = "B.Tech",
            Code = $"BT{suffix[..4]}",
            TotalSemesters = 8,
            IsActive = true
        };
        db.CoursePrograms.Add(program);

        var dept = new Department { Id = Guid.NewGuid(), CollegeId = college.Id, CourseProgramId = program.Id, Code = "CSE", Name = "Computer Science" };
        db.Departments.Add(dept);

        var session = new AcademicSession
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            Label = "2026-27",
            StartDate = DateTime.UtcNow.AddMonths(-2),
            EndDate = DateTime.UtcNow.AddMonths(10),
            IsActive = true
        };
        db.AcademicSessions.Add(session);

        var sem5 = new SemesterTerm
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            AcademicSessionId = session.Id,
            SemesterNumber = 5,
            SemesterName = "Semester 5",
            Parity = SemesterParity.Odd,
            IsActive = true
        };
        db.SemesterTerms.Add(sem5);

        var coordinator = new UserAccount
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            FullName = "Coord User",
            Email = $"coord.{suffix}@sf.edu",
            EnrollmentOrEmployeeCode = $"FAC-{suffix[..4]}",
            PasswordHash = "hash",
            Role = UserRole.Faculty,
            IsProjectCoordinator = true,
            IsActive = true,
            IsActivated = true
        };
        var lead1 = new UserAccount
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            FullName = "Lead One",
            Email = $"lead1.{suffix}@sf.edu",
            EnrollmentOrEmployeeCode = $"USN1-{suffix[..4]}",
            PasswordHash = "hash",
            Role = UserRole.Student,
            IsActive = true,
            IsActivated = true
        };
        var peer1 = new UserAccount
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            FullName = "Peer One",
            Email = $"peer1.{suffix}@sf.edu",
            EnrollmentOrEmployeeCode = $"USN2-{suffix[..4]}",
            PasswordHash = "hash",
            Role = UserRole.Student,
            IsActive = true,
            IsActivated = true
        };
        var lead2 = new UserAccount
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            FullName = "Lead Two",
            Email = $"lead2.{suffix}@sf.edu",
            EnrollmentOrEmployeeCode = $"USN3-{suffix[..4]}",
            PasswordHash = "hash",
            Role = UserRole.Student,
            IsActive = true,
            IsActivated = true
        };
        db.Users.AddRange(coordinator, lead1, peer1, lead2);

        foreach (var st in new[] { lead1, peer1, lead2 })
        {
            db.StudentAcademicEnrollments.Add(new StudentAcademicEnrollment
            {
                CollegeId = college.Id,
                StudentUserId = st.Id,
                DepartmentId = dept.Id,
                CourseProgramId = program.Id,
                CurrentSemesterTermId = sem5.Id,
                AcademicStatus = AcademicStatus.Active
            });
        }

        var track = new AcademicTrack
        {
            Id = Guid.NewGuid(),
            CollegeId = college.Id,
            DepartmentId = dept.Id,
            AcademicSessionId = session.Id,
            CourseProgramId = program.Id,
            SemesterTermId = sem5.Id,
            Name = "Minor 1",
            AcademicYear = "2026-2027",
            ParticipationMode = ParticipationMode.Team,
            Status = AcademicTrackStatus.Open,
            IsActive = true,
            MinTeamSize = 2,
            MaxTeamSize = 4,
            CoordinatorUserId = coordinator.Id,
            RegistrationOpensUtc = DateTime.UtcNow.AddDays(-1),
            ProposalDeadlineUtc = DateTime.UtcNow.AddDays(30)
        };
        db.AcademicTracks.Add(track);

        await db.SaveChangesAsync();
        return (college.Id, dept.Id, track.Id, coordinator.Id, lead1.Id, peer1.Id, lead2.Id);
    }

    [Fact]
    public async Task SimplifiedFlow_ExistingAndOwnIdeas_ToTeamFormation_AndCoordinatorApproval()
    {
        var (collegeId, deptId, trackId, coordId, lead1Id, peer1Id, lead2Id) = await SeedAsync();

        var coordToken = GenerateToken(coordId, collegeId, deptId, UserRole.Faculty, isCoordinator: true);
        var lead1Token = GenerateToken(lead1Id, collegeId, deptId, UserRole.Student);
        var peer1Token = GenerateToken(peer1Id, collegeId, deptId, UserRole.Student);
        var lead2Token = GenerateToken(lead2Id, collegeId, deptId, UserRole.Student);

        // 1. Coordinator adds an Existing Approved Idea
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", coordToken);
        var addExistingRes = await _client.PostAsJsonAsync("/api/coordinator/project-ideas", new SubmitProjectIdeaRequest
        {
            AcademicTrackId = trackId,
            Title = "Smart Campus Grid",
            Abstract = "Build an IoT-based campus energy monitoring and optimization platform.",
            DomainTag = "IoT",
            SdgCode = "SDG-7"
        });
        Assert.Equal(HttpStatusCode.OK, addExistingRes.StatusCode);
        var existingIdea = await addExistingRes.Content.ReadFromJsonAsync<ProjectIdeaItemDto>();
        Assert.NotNull(existingIdea);
        Assert.Equal(ProjectIdeaStatus.Approved, existingIdea!.Status);
        Assert.Equal(ProjectIdeaSource.Existing, existingIdea.Source);

        // 2. Lead1 submits Own Idea (starts PendingApproval, cannot form team until approved)
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", lead1Token);
        var submitOwnRes = await _client.PostAsJsonAsync("/api/student/project-ideas", new SubmitProjectIdeaRequest
        {
            AcademicTrackId = trackId,
            Title = "AI Attendance Verifier",
            ProblemStatement = "Manual attendance takes 10 minutes per lecture and is prone to proxy.",
            ProposedSolution = "Automated classroom attendance verification using privacy-preserving edge vision.",
            DomainTag = "AI & ML",
            SdgCode = "SDG-4",
            SecondarySdgCodes = new List<string> { "SDG-9" }
        });
        Assert.Equal(HttpStatusCode.OK, submitOwnRes.StatusCode);
        var ownIdea = await submitOwnRes.Content.ReadFromJsonAsync<ProjectIdeaItemDto>();
        Assert.NotNull(ownIdea);
        Assert.Equal(ProjectIdeaStatus.PendingApproval, ownIdea!.Status);
        Assert.Equal("SDG-4", ownIdea.SdgCode);
        Assert.Single(ownIdea.SecondarySdgCodes);

        // Reject invalid free-text domain
        var invalidDomainRes = await _client.PostAsJsonAsync("/api/student/project-ideas", new SubmitProjectIdeaRequest
        {
            AcademicTrackId = trackId,
            Title = "Invalid Domain Idea",
            ProblemStatement = "Problem statement that is definitely longer than ten characters.",
            ProposedSolution = "Proposed solution that is definitely longer than ten characters.",
            DomainTag = "Random Custom Domain"
        });
        Assert.Equal(HttpStatusCode.BadRequest, invalidDomainRes.StatusCode);

        // Allow student submission with NO SDG selected (optional)
        var noSdgRes = await _client.PostAsJsonAsync("/api/student/project-ideas", new SubmitProjectIdeaRequest
        {
            AcademicTrackId = trackId,
            Title = "No SDG Selected Idea",
            ProblemStatement = "Problem statement that is definitely longer than ten characters.",
            ProposedSolution = "Proposed solution that is definitely longer than ten characters.",
            DomainTag = "Web Development"
        });
        Assert.Equal(HttpStatusCode.OK, noSdgRes.StatusCode);
        var noSdgIdea = await noSdgRes.Content.ReadFromJsonAsync<ProjectIdeaItemDto>();
        Assert.Equal(string.Empty, noSdgIdea!.SdgCode);

        var prematureTeamRes = await _client.PostAsJsonAsync("/api/student/teams", new CreateStudentTeamRequest
        {
            AcademicTrackId = trackId,
            ProjectIdeaId = ownIdea.Id,
            TeamName = "Premature Team"
        });
        Assert.Equal(HttpStatusCode.BadRequest, prematureTeamRes.StatusCode);

        // 3. Coordinator approves Lead1's Own Idea
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", coordToken);
        var approveIdeaRes = await _client.PostAsJsonAsync($"/api/coordinator/project-ideas/{ownIdea.Id}/review", new ReviewProjectIdeaRequest
        {
            IsApproved = true
        });
        Assert.Equal(HttpStatusCode.OK, approveIdeaRes.StatusCode);

        // 4. Lead1 forms Team from their Approved Own Idea, invites Peer1, Peer1 accepts
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", lead1Token);
        var createTeamRes = await _client.PostAsJsonAsync("/api/student/teams", new CreateStudentTeamRequest
        {
            AcademicTrackId = trackId,
            ProjectIdeaId = ownIdea.Id,
            TeamName = "EdgeVision Team",
            CreatorRole = "ML Engineer"
        });
        Assert.Equal(HttpStatusCode.OK, createTeamRes.StatusCode);
        var roster = await createTeamRes.Content.ReadFromJsonAsync<StudentTeamRosterDto>();
        Assert.NotNull(roster);
        Assert.Equal(ProjectStatus.Draft, roster!.Status);

        var inviteRes = await _client.PostAsJsonAsync("/api/student/teams/invitations", new SendTeamInvitationRequest
        {
            InviteeStudentId = peer1Id
        });
        Assert.Equal(HttpStatusCode.OK, inviteRes.StatusCode);
        var invitation = await inviteRes.Content.ReadFromJsonAsync<TeamInvitationDto>();
        Assert.NotNull(invitation);

        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", peer1Token);
        var acceptRes = await _client.PostAsJsonAsync($"/api/student/invitations/{invitation!.Id}/accept", new { });
        Assert.Equal(HttpStatusCode.OK, acceptRes.StatusCode);

        // 5. Lead1 submits Team for Coordinator Approval (Draft -> PendingCoordinator directly)
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", lead1Token);
        var submitTeamRes = await _client.PostAsJsonAsync("/api/student/teams/current/submit", new SubmitTeamForApprovalRequest());
        Assert.Equal(HttpStatusCode.OK, submitTeamRes.StatusCode);

        // 6. Coordinator assigns a Faculty Guide and approves Team (PendingCoordinator -> ActiveBuild)
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", coordToken);
        var assignGuideRes = await _client.PostAsJsonAsync($"/api/coordinator/teams/{roster.TeamId}/assign-guide", new
        {
            GuideUserId = coordId,
            Reason = "Assigned guide before team approval"
        });
        Assert.Equal(HttpStatusCode.OK, assignGuideRes.StatusCode);

        var approveTeamRes = await _client.PostAsJsonAsync($"/api/coordinator/teams/{roster.TeamId}/approve", new { });
        Assert.Equal(HttpStatusCode.OK, approveTeamRes.StatusCode);

        // Verify Lead2 can still select the Existing Approved Idea directly without redundant approval
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", lead2Token);
        var lead2IdeasRes = await _client.GetFromJsonAsync<StudentProjectIdeasResponse>($"/api/student/project-ideas?trackId={trackId}");
        Assert.NotNull(lead2IdeasRes);
        Assert.Contains(lead2IdeasRes!.ExistingIdeas, i => i.Id == existingIdea.Id);

        var createFromExistingRes = await _client.PostAsJsonAsync("/api/student/teams", new CreateStudentTeamRequest
        {
            AcademicTrackId = trackId,
            ProjectIdeaId = existingIdea.Id,
            TeamName = "Grid Builders",
            CreatorRole = "IoT Lead"
        });
        Assert.Equal(HttpStatusCode.OK, createFromExistingRes.StatusCode);
    }

    [Fact]
    public async Task CoordinatorBulkExcelIdeas_TemplatePreviewValidationAndImport_SharesSingleWorkflow()
    {
        var (collegeId, deptId, trackId, coordId, _, _, lead2Id) = await SeedAsync();
        var coordToken = GenerateToken(coordId, collegeId, deptId, UserRole.Faculty, isCoordinator: true);
        var studentToken = GenerateToken(lead2Id, collegeId, deptId, UserRole.Student);

        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", coordToken);

        // 1. Download Excel template and verify headers
        var templateRes = await _client.GetAsync("/api/coordinator/project-ideas/template");
        Assert.Equal(HttpStatusCode.OK, templateRes.StatusCode);
        var templateBytes = await templateRes.Content.ReadAsByteArrayAsync();
        Assert.True(templateBytes.Length > 0);

        using var ms = new MemoryStream(templateBytes);
        using var wb = new ClosedXML.Excel.XLWorkbook(ms);
        var ws = wb.Worksheet(1);
        Assert.Equal("Project Title", ws.Cell(1, 1).GetString());
        Assert.Equal("Problem Statement", ws.Cell(1, 2).GetString());
        Assert.Equal("Proposed Solution", ws.Cell(1, 3).GetString());
        Assert.Equal("Domain", ws.Cell(1, 4).GetString());
        Assert.Equal("SDG Goals (Optional)", ws.Cell(1, 5).GetString());

        // 2. Single-idea entry using structured 4 fields + optional SDGs
        var singleRes = await _client.PostAsJsonAsync("/api/coordinator/project-ideas", new SubmitProjectIdeaRequest
        {
            AcademicTrackId = trackId,
            Title = "Existing Single Idea",
            ProblemStatement = "Students struggle to track lab equipment availability in real time.",
            ProposedSolution = "Build an RFID-backed lab inventory portal with live booking.",
            DomainTag = "IoT",
            SdgCode = "SDG-9",
            SecondarySdgCodes = new List<string> { "SDG-4", "SDG-11" }
        });
        Assert.Equal(HttpStatusCode.OK, singleRes.StatusCode);

        // 3. Build an Excel upload with 1 valid row (with SDGs "4, 9, 11") + 1 duplicate/invalid row
        ws.Cell(2, 1).Value = "Bulk Imported Idea";
        ws.Cell(2, 2).Value = "Manual attendance sheets cause errors and delays across departments.";
        ws.Cell(2, 3).Value = "Create a QR + geofenced attendance verification web application.";
        ws.Cell(2, 4).Value = "Web Development";
        ws.Cell(2, 5).Value = "4, 9, 11";

        ws.Cell(3, 1).Value = "Existing Single Idea"; // Duplicate of DB idea!
        ws.Cell(3, 2).Value = "Duplicate problem statement that is long enough.";
        ws.Cell(3, 3).Value = "Duplicate proposed solution that is long enough.";
        ws.Cell(3, 4).Value = "IoT";
        ws.Cell(3, 5).Value = "4, 4"; // Duplicate SDG too!

        using var uploadStream = new MemoryStream();
        wb.SaveAs(uploadStream);
        uploadStream.Position = 0;

        using var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(uploadStream.ToArray());
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        form.Add(fileContent, "file", "ideas.xlsx");

        var previewRes = await _client.PostAsync($"/api/coordinator/project-ideas/bulk-preview?trackId={trackId}", form);
        Assert.Equal(HttpStatusCode.OK, previewRes.StatusCode);
        var preview = await previewRes.Content.ReadFromJsonAsync<BulkIdeaPreviewResponse>();
        Assert.NotNull(preview);
        Assert.Equal(2, preview!.TotalRows);
        Assert.Equal(1, preview.ValidRows);
        Assert.Equal(1, preview.InvalidRows);
        Assert.True(preview.Rows[0].IsValid);
        Assert.False(preview.Rows[1].IsValid);

        // 4. Bulk import with invalid/duplicate row must reject (no silent partial import)
        var badImportRes = await _client.PostAsJsonAsync("/api/coordinator/project-ideas/bulk", new BulkImportProjectIdeasRequest
        {
            AcademicTrackId = trackId,
            Ideas = preview.Rows.Select(r => new SubmitProjectIdeaRequest
            {
                Title = r.Title,
                ProblemStatement = r.ProblemStatement,
                ProposedSolution = r.ProposedSolution,
                DomainTag = r.DomainTag,
                SdgCode = r.SdgCode,
                SecondarySdgCodes = r.SecondarySdgCodes
            }).ToList()
        });
        Assert.Equal(HttpStatusCode.BadRequest, badImportRes.StatusCode);

        // 5. Bulk import with only valid rows succeeds
        var validImportRes = await _client.PostAsJsonAsync("/api/coordinator/project-ideas/bulk", new BulkImportProjectIdeasRequest
        {
            AcademicTrackId = trackId,
            Ideas = preview.Rows.Where(r => r.IsValid).Select(r => new SubmitProjectIdeaRequest
            {
                Title = r.Title,
                ProblemStatement = r.ProblemStatement,
                ProposedSolution = r.ProposedSolution,
                DomainTag = r.DomainTag,
                SdgCode = r.SdgCode,
                SecondarySdgCodes = r.SecondarySdgCodes
            }).ToList()
        });
        Assert.Equal(HttpStatusCode.OK, validImportRes.StatusCode);

        // 6. Both single & bulk ideas appear identically in Student's ExistingIdeas list
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var studentIdeas = await _client.GetFromJsonAsync<StudentProjectIdeasResponse>($"/api/student/project-ideas?trackId={trackId}");
        Assert.NotNull(studentIdeas);
        Assert.Contains(studentIdeas!.ExistingIdeas, i => i.Title == "Existing Single Idea" && i.Source == ProjectIdeaSource.Existing && i.Status == ProjectIdeaStatus.Approved);
        Assert.Contains(studentIdeas.ExistingIdeas, i => i.Title == "Bulk Imported Idea" && i.Source == ProjectIdeaSource.Existing && i.Status == ProjectIdeaStatus.Approved);
    }

    [Fact]
    public async Task HodV1Rule_OneActiveProjectPerSemester_AllowsNextAfterClose()
    {
        var (collegeId, deptId, existingTrackId, _, _, _, _) = await SeedAsync();

        Guid hodId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ProjectHubDbContext>();
            var tenantContext = scope.ServiceProvider.GetRequiredService<ITenantContext>();
            tenantContext.IsSuperAdmin = true;
            tenantContext.IsTrustedSystemSeeder = true;
            tenantContext.CollegeId = collegeId;

            var hod = new UserAccount
            {
                Id = Guid.NewGuid(),
                CollegeId = collegeId,
                DepartmentId = deptId,
                FullName = "HOD User",
                Email = $"hod.{Guid.NewGuid():N}@sf.edu",
                EnrollmentOrEmployeeCode = $"HOD-{Guid.NewGuid().ToString("N")[..4]}",
                PasswordHash = "hash",
                Role = UserRole.HOD,
                IsActive = true,
                IsActivated = true
            };
            db.Users.Add(hod);
            await db.SaveChangesAsync();
            hodId = hod.Id;
        }

        var hodToken = GenerateToken(hodId, collegeId, deptId, UserRole.HOD);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", hodToken);

        // 1. SeedAsync already created an Open track for Semester 5 -> creating another for Sem 5 must return 409 Conflict
        var blockedRes = await _client.PostAsJsonAsync("/api/hod/tracks", new CreateDepartmentTrackRequest
        {
            Name = "Minor 1 — Sem 5 (Duplicate)",
            AcademicYear = "2026-2027",
            SemesterNumber = 5,
            LaunchImmediately = true
        });
        Assert.Equal(HttpStatusCode.Conflict, blockedRes.StatusCode);

        // 2. Close the existing Semester 5 track
        var closeRes = await _client.PostAsJsonAsync($"/api/hod/tracks/{existingTrackId}/close", new { });
        Assert.Equal(HttpStatusCode.OK, closeRes.StatusCode);

        // 3. Now HOD can create the next project for Semester 5
        var nextRes = await _client.PostAsJsonAsync("/api/hod/tracks", new CreateDepartmentTrackRequest
        {
            Name = "Minor 1 — Next Cycle",
            AcademicYear = "2026-2027",
            SemesterNumber = 5,
            LaunchImmediately = true
        });
        Assert.True(nextRes.IsSuccessStatusCode, $"Expected success creating next track after close, got {nextRes.StatusCode}");

        // 4. Concurrent track creation for another semester (Semester 6) must allow only 1 and reject the other (409 Conflict)
        var c1 = _factory.CreateClient();
        var c2 = _factory.CreateClient();
        c1.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", hodToken);
        c2.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", hodToken);

        var t1 = c1.PostAsJsonAsync("/api/hod/tracks", new CreateDepartmentTrackRequest
        {
            Name = "Minor 2 — Sem 6 Race",
            AcademicYear = "2026-2027",
            SemesterNumber = 6,
            LaunchImmediately = true
        });
        var t2 = c2.PostAsJsonAsync("/api/hod/tracks", new CreateDepartmentTrackRequest
        {
            Name = "Minor 2 — Sem 6 Race B",
            AcademicYear = "2026-2027",
            SemesterNumber = 6,
            LaunchImmediately = true
        });
        await Task.WhenAll(t1, t2);
        var raceStatuses = new[] { t1.Result.StatusCode, t2.Result.StatusCode };
        Assert.Contains(HttpStatusCode.Conflict, raceStatuses);
        Assert.Contains(raceStatuses, s => s == HttpStatusCode.OK || s == HttpStatusCode.Created);
    }
}
