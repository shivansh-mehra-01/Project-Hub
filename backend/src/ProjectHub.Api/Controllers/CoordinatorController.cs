using System.Security.Cryptography;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using ProjectHub.Api.Authorization;
using ProjectHub.Application.Common.Models;
using ProjectHub.Application.Common.Validation;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;
using ProjectHub.Infrastructure.Security;

namespace ProjectHub.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Policy = ProjectHubPolicies.CoordinatorOrHod)]
public class CoordinatorController : ControllerBase
{
    private readonly ProjectHubDbContext _context;
    private readonly ITenantContext _tenantContext;
    private readonly IEmailOutboxService _emailOutbox;
    private readonly IWebHostEnvironment _environment;
    private readonly ILogger<CoordinatorController> _logger;

    public CoordinatorController(
        ProjectHubDbContext context,
        ITenantContext tenantContext,
        IEmailOutboxService emailOutbox,
        IWebHostEnvironment environment,
        ILogger<CoordinatorController> logger)
    {
        _context = context;
        _tenantContext = tenantContext;
        _emailOutbox = emailOutbox;
        _environment = environment;
        _logger = logger;
    }

    private async Task<(Guid? DepartmentId, string? ErrorMessage)> ResolveCoordinatorDepartmentAsync()
    {
        var collegeId = _tenantContext.CollegeId;
        if (!collegeId.HasValue || collegeId.Value == Guid.Empty)
        {
            return (null, "Active institutional tenant context required.");
        }

        var userId = _tenantContext.UserId;
        if (!userId.HasValue || userId.Value == Guid.Empty)
        {
            return (null, "Authenticated user identity required.");
        }

        if (_tenantContext.IsSuperAdmin)
        {
            var firstDeptId = _tenantContext.DepartmentId ?? await _context.Departments
                .Where(d => d.CollegeId == collegeId.Value && !d.IsDeleted)
                .Select(d => (Guid?)d.Id)
                .FirstOrDefaultAsync();
            return (firstDeptId, null);
        }

        var user = await _context.Users
            .FirstOrDefaultAsync(u => u.Id == userId.Value && u.CollegeId == collegeId.Value && !u.IsDeleted);

        if (user == null || !user.IsActive)
        {
            return (null, "User account is inactive or not found.");
        }

        // Must hold active coordinator capability or be HOD
        if (user.Role != UserRole.HOD && !user.IsProjectCoordinator)
        {
            return (null, "User does not hold active Project Coordinator authority.");
        }

        var deptId = _tenantContext.DepartmentId ?? user.DepartmentId;
        if (deptId.HasValue && deptId.Value != Guid.Empty)
        {
            var exists = await _context.Departments
                .AnyAsync(d => d.Id == deptId.Value && d.CollegeId == collegeId.Value && !d.IsDeleted);
            if (exists)
            {
                return (deptId.Value, null);
            }
        }

        if (user.Role == UserRole.HOD)
        {
            var hodDept = await _context.Departments
                .FirstOrDefaultAsync(d => d.CollegeId == collegeId.Value && d.HodUserId == userId.Value && !d.IsDeleted);
            if (hodDept != null)
            {
                return (hodDept.Id, null);
            }
        }

        return (null, "No authorized department assignment found for this Project Coordinator.");
    }

    [HttpGet("tracks")]
    public async Task<ActionResult<List<CollegeTrackDto>>> GetAssignedTracks()
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var query = _context.AcademicTracks
            .Include(t => t.CoordinatorUser)
            .Include(t => t.Department)
            .Include(t => t.SemesterTerm)
            .Where(t => t.CollegeId == collegeId && !t.IsDeleted);

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue)
        {
            query = query.Where(t => t.DepartmentId == coordDeptId.Value);
        }

        var isHodOrAdmin = _tenantContext.Role == UserRole.HOD || _tenantContext.Role == UserRole.CollegeAdmin || _tenantContext.IsSuperAdmin;
        if (!isHodOrAdmin)
        {
            query = query.Where(t => t.CoordinatorUserId == callerId);
        }

        var tracks = await query
            .OrderByDescending(t => t.IsActive)
            .ThenBy(t => t.SemesterTerm != null ? t.SemesterTerm.SemesterNumber : 0)
            .ThenBy(t => t.Name)
            .Select(t => new CollegeTrackDto
            {
                Id = t.Id,
                CollegeId = t.CollegeId,
                DepartmentId = t.DepartmentId,
                DepartmentCode = t.Department != null ? t.Department.Code : null,
                AcademicSessionId = t.AcademicSessionId,
                SemesterTermId = t.SemesterTermId,
                SemesterNumber = t.SemesterTerm != null ? t.SemesterTerm.SemesterNumber : null,
                SemesterName = t.SemesterTerm != null ? t.SemesterTerm.SemesterName : null,
                Name = t.Name,
                AcademicYear = t.AcademicYear,
                ParticipationMode = t.ParticipationMode,
                EnrolmentMode = t.EnrolmentMode,
                MinTeamSize = t.MinTeamSize,
                MaxTeamSize = t.MaxTeamSize,
                Status = t.Status,
                IsActive = t.IsActive,
                CoordinatorUserId = t.CoordinatorUserId,
                CoordinatorName = t.CoordinatorUser != null ? t.CoordinatorUser.FullName : null,
                ProposalDeadlineUtc = t.ProposalDeadlineUtc,
                FinalSubmissionDeadlineUtc = t.FinalSubmissionDeadlineUtc,
            })
            .ToListAsync();

        return Ok(tracks);
    }

    [HttpGet("teams")]
    public async Task<ActionResult<List<ProjectProposalDto>>> GetTeams([FromQuery] Guid? trackId)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var query = _context.ProjectTeams
            .Include(t => t.GuideUser)
            .Include(t => t.PreferredGuideUser)
            .Include(t => t.AcademicTrack)
            .Include(t => t.Members)
                .ThenInclude(m => m.User)
            .Where(t => t.CollegeId == collegeId && !t.IsDeleted);

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue)
        {
            query = query.Where(t => t.DepartmentId == coordDeptId.Value);
        }

        if (trackId.HasValue) query = query.Where(t => t.AcademicTrackId == trackId.Value);

        var teams = await query
            .OrderBy(t => t.TeamCode)
            .Select(t => new ProjectProposalDto
            {
                TeamId = t.Id,
                TeamCode = t.TeamCode,
                TeamName = t.TeamName,
                Title = t.Title,
                Abstract = t.Abstract,
                DomainTag = t.DomainTag,
                SdgCode = t.SdgCode,
                Status = t.Status,
                GuideUserId = t.GuideUserId,
                GuideName = t.GuideUser != null ? t.GuideUser.FullName : null,
                MemberCount = t.Members.Count(m => !m.IsDeleted),
                SimilarityScorePct = t.SimilarityScorePct,
                SimilarProjectCode = t.SimilarProjectCode,
                TrackName = t.AcademicTrack != null ? t.AcademicTrack.Name : null,
                PreferredGuideUserId = t.PreferredGuideUserId,
                PreferredGuideName = t.PreferredGuideUser != null ? t.PreferredGuideUser.FullName : null,
                GuidePreferenceStatus = t.GuidePreferenceStatus.ToString(),
                Members = t.Members
                    .Where(m => !m.IsDeleted && m.User != null)
                    .OrderByDescending(m => m.IsTeamLead)
                    .ThenBy(m => m.User!.FullName)
                    .Select(m => new HodProjectMemberDto
                    {
                        UserId = m.UserId,
                        FullName = m.User!.FullName,
                        EnrollmentNumber = m.User.EnrollmentOrEmployeeCode,
                        IsTeamLead = m.IsTeamLead,
                        ModuleResponsibility = m.ModuleResponsibility
                    })
                    .ToList()
            })
            .ToListAsync();

        return Ok(teams);
    }

    [HttpGet("faculty")]
    public async Task<ActionResult<List<object>>> GetDepartmentFaculty()
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var query = _context.Users
            .Where(u => u.CollegeId == collegeId && (u.Role == UserRole.Faculty || u.Role == UserRole.HOD) && !u.IsDeleted && u.IsActive);

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue)
        {
            query = query.Where(u => u.DepartmentId == coordDeptId.Value);
        }

        var faculty = await query
            .OrderBy(u => u.FullName)
            .Select(u => new
            {
                id = u.Id,
                fullName = u.FullName,
                designation = u.Designation,
                currentMentoredTeams = u.GuidedTeams.Count(t => !t.IsDeleted && t.Status != ProjectStatus.Archived && t.Status != ProjectStatus.Completed),
                maxMentorTeams = u.MaxMentorTeams,
                isAvailable = u.GuidedTeams.Count(t => !t.IsDeleted && t.Status != ProjectStatus.Archived && t.Status != ProjectStatus.Completed) < u.MaxMentorTeams
            })
            .ToListAsync();

        return Ok(faculty);
    }

    [HttpPost("teams/{teamId}/assign-guide")]
    public async Task<IActionResult> AssignGuide(Guid teamId, [FromBody] AssignGuideRequest request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        if (request.GuideUserId == Guid.Empty)
        {
            return BadRequest(new { message = "Selected user is not an eligible faculty mentor." });
        }

        // Phase 5.2 Concurrency Hardening: Wrap allocation in execution strategy + explicit transaction and acquire pessimistic row lock
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync<IActionResult>(async () =>
        {
            await using var tx = await _context.Database.BeginTransactionAsync();

            if (_context.Database.IsNpgsql())
            {
                await _context.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT \"Id\" FROM \"UserAccounts\" WHERE \"Id\" = {request.GuideUserId} FOR UPDATE;");
            }

            var team = await _context.ProjectTeams
                .Include(t => t.GuideUser)
                .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted);

            if (team == null) return NotFound(new { message = "Team not found." });

            if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && team.DepartmentId != coordDeptId.Value)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "Coordinators can only assign guides to teams within their appointed department." });
            }

            var guide = await _context.Users
                .FirstOrDefaultAsync(u => u.Id == request.GuideUserId && u.CollegeId == collegeId && !u.IsDeleted);

            if (guide == null || (guide.Role != UserRole.Faculty && guide.Role != UserRole.HOD))
            {
                return BadRequest(new { message = "Selected user is not an eligible faculty mentor." });
            }

            if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && guide.DepartmentId != coordDeptId.Value)
            {
                return BadRequest(new { message = "Selected faculty mentor belongs to another department." });
            }

            var currentLoad = await _context.ProjectTeams
                .CountAsync(t => t.GuideUserId == guide.Id && t.CollegeId == collegeId && !t.IsDeleted && t.Status != ProjectStatus.Archived && t.Status != ProjectStatus.Completed && t.Id != team.Id);

            if (currentLoad >= guide.MaxMentorTeams)
            {
                return BadRequest(new { message = $"Faculty member '{guide.FullName}' has reached their maximum mentorship capacity of {guide.MaxMentorTeams} teams." });
            }

            if (request.Reason != null && request.Reason.Trim().Length > 500)
            {
                return BadRequest(new { message = "Allocation reason cannot exceed 500 characters." });
            }

            var previousGuideId = team.GuideUserId;
            var previousGuideName = team.GuideUser?.FullName;
            var reason = !string.IsNullOrWhiteSpace(request.Reason)
                ? request.Reason.Trim()
                : (previousGuideId.HasValue ? "Guide reassigned by Coordinator" : "Guide allocated by Coordinator");

            team.GuideUserId = guide.Id;
            team.GuidePreferenceStatus = GuidePreferenceStatus.Allocated;
            team.GuideAllocatedAtUtc = DateTime.UtcNow;
            team.GuideAllocatedByUserId = _tenantContext.UserId;
            team.GuideAllocationRemarks = reason;

            var excLog = new ExceptionAuditLog
            {
                CollegeId = collegeId,
                DepartmentId = team.DepartmentId,
                ProjectTeamId = team.Id,
                ActionType = ExceptionActionType.ReassignGuide,
                TargetUserId = guide.Id,
                Reason = reason,
                PreviousValueJson = System.Text.Json.JsonSerializer.Serialize(new { guideUserId = previousGuideId, guideName = previousGuideName }),
                NewValueJson = System.Text.Json.JsonSerializer.Serialize(new { guideUserId = guide.Id, guideName = guide.FullName }),
                RequestedByUserId = _tenantContext.UserId ?? guide.Id,
                ApprovedByUserId = _tenantContext.UserId ?? guide.Id,
                ApprovedAtUtc = DateTime.UtcNow
            };
            await _context.ExceptionAuditLogs.AddAsync(excLog);

            var audit = new PlatformAuditLog
            {
                ActorUserId = _tenantContext.UserId,
                Action = previousGuideId.HasValue ? "COORDINATOR_GUIDE_REASSIGNED" : "COORDINATOR_GUIDE_ALLOCATED",
                TargetTenantId = collegeId,
                TargetEntity = "ProjectTeam",
                MetadataJson = System.Text.Json.JsonSerializer.Serialize(new
                {
                    teamId = team.Id,
                    teamCode = team.TeamCode,
                    previousGuideId,
                    newGuideId = guide.Id,
                    reason
                }),
                OccurredAtUtc = DateTime.UtcNow
            };
            await _context.PlatformAuditLogs.AddAsync(audit);

            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            return Ok(new { success = true, teamId = team.Id, guideId = guide.Id, guideName = guide.FullName });
        });
    }

    [HttpPost("teams/{teamId}/reject-guide-request")]
    public async Task<IActionResult> RejectGuideRequest(Guid teamId, [FromBody] RejectGuidePreferenceRequest request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var team = await _context.ProjectTeams
            .Include(t => t.PreferredGuideUser)
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted);

        if (team == null) return NotFound(new { message = "Team not found." });

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && team.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Coordinators can only manage teams within their appointed department." });
        }

        if (team.GuideUserId.HasValue)
        {
            return BadRequest(new { message = "An official faculty guide has already been allocated to this team. Guide changes must be processed via official guide reassignment." });
        }

        if (string.IsNullOrWhiteSpace(request?.Reason) || request.Reason.Trim().Length < 5)
        {
            return BadRequest(new { message = "A mandatory rejection or return reason (minimum 5 characters) is required." });
        }

        if (request.Reason.Trim().Length > 500)
        {
            return BadRequest(new { message = "Rejection reason cannot exceed 500 characters." });
        }

        if (team.GuidePreferenceStatus != GuidePreferenceStatus.Requested && !team.PreferredGuideUserId.HasValue)
        {
            return BadRequest(new { message = "This team does not currently have a pending guide preference request." });
        }

        var reason = request.Reason.Trim();
        team.GuidePreferenceStatus = GuidePreferenceStatus.Rejected;
        team.GuideAllocationRemarks = reason;
        team.GuideUserId = null; // Explicitly ensure no official allocation

        var caller = await _context.Users.FindAsync(_tenantContext.UserId);
        var excLog = new ExceptionAuditLog
        {
            CollegeId = collegeId,
            DepartmentId = team.DepartmentId,
            ProjectTeamId = team.Id,
            ActionType = ExceptionActionType.RejectProposal,
            TargetUserId = team.PreferredGuideUserId,
            Reason = $"[GUIDE_REQUEST_REJECTED] {reason}",
            PreviousValueJson = System.Text.Json.JsonSerializer.Serialize(new { preferredGuideId = team.PreferredGuideUserId, preferredGuideName = team.PreferredGuideUser?.FullName }),
            NewValueJson = System.Text.Json.JsonSerializer.Serialize(new { guidePreferenceStatus = GuidePreferenceStatus.Rejected.ToString(), remarks = reason }),
            RequestedByUserId = _tenantContext.UserId ?? Guid.Empty,
            ApprovedByUserId = _tenantContext.UserId ?? Guid.Empty,
            ApprovedAtUtc = DateTime.UtcNow
        };
        await _context.ExceptionAuditLogs.AddAsync(excLog);

        var audit = new PlatformAuditLog
        {
            ActorUserId = _tenantContext.UserId,
            ActorEmail = caller?.Email ?? string.Empty,
            Action = "COORDINATOR_GUIDE_REQUEST_REJECTED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectTeam",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                teamId = team.Id,
                teamCode = team.TeamCode,
                preferredGuideId = team.PreferredGuideUserId,
                reason
            }),
            OccurredAtUtc = DateTime.UtcNow
        };
        await _context.PlatformAuditLogs.AddAsync(audit);

        await _context.SaveChangesAsync();
        return Ok(new { success = true, teamId = team.Id, status = GuidePreferenceStatus.Rejected.ToString(), reason });
    }

    [HttpPost("proposals/{teamId}/verify")]
    [HttpPost("proposals/{teamId}/endorse")]
    public async Task<IActionResult> VerifyProposal(Guid teamId, [FromBody] SubmitProposalRequest? request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted);

        if (team == null) return NotFound(new { message = "Team proposal not found." });

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && team.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Project Coordinators are restricted to verifying proposals within their appointed department." });
        }

        if (team.Status != ProjectStatus.PendingCoordinator)
        {
            return BadRequest(new { message = $"Only proposals in PendingCoordinator status can be verified by the Coordinator. Current status is {team.Status}." });
        }

        if (!team.GuideUserId.HasValue)
        {
            return BadRequest(new { message = "Please assign a Faculty Guide before forwarding this proposal to HOD." });
        }

        var prevStatus = team.Status;
        team.Status = ProjectStatus.PendingHOD;

        var remarks = request?.Remarks ?? "Verified by Department Project Coordinator";
        var audit = new PlatformAuditLog
        {
            ActorUserId = _tenantContext.UserId,
            Action = "COORDINATOR_PROPOSAL_VERIFIED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectTeam",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                teamId = team.Id,
                teamCode = team.TeamCode,
                previousStatus = prevStatus.ToString(),
                newStatus = team.Status.ToString(),
                remarks
            }),
            OccurredAtUtc = DateTime.UtcNow
        };
        await _context.PlatformAuditLogs.AddAsync(audit);
        await _context.SaveChangesAsync();

        return Ok(new { success = true, teamId = team.Id, status = team.Status.ToString(), message = "Proposal verified and forwarded to HOD for final sanction." });
    }

    [HttpPost("proposals/{teamId}/return")]
    public async Task<IActionResult> ReturnProposal(Guid teamId, [FromBody] ReturnProposalRequest? request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted);

        if (team == null) return NotFound(new { message = "Team proposal not found." });

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && team.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Project Coordinators are restricted to returning proposals within their appointed department." });
        }

        if (team.Status != ProjectStatus.PendingCoordinator)
        {
            return BadRequest(new { message = $"Only proposals in PendingCoordinator status can be returned. Current status is {team.Status}." });
        }

        var remarks = request?.Remarks ?? request?.Reason ?? "Returned for revision by Project Coordinator";
        var prevStatus = team.Status;
        team.Status = ProjectStatus.Draft;
        team.IsRosterLocked = false;

        var excLog = new ExceptionAuditLog
        {
            CollegeId = collegeId,
            DepartmentId = team.DepartmentId,
            ProjectTeamId = team.Id,
            ActionType = ExceptionActionType.ReturnProposal,
            Reason = remarks.Trim(),
            PreviousValueJson = System.Text.Json.JsonSerializer.Serialize(new { status = prevStatus.ToString() }),
            NewValueJson = System.Text.Json.JsonSerializer.Serialize(new { status = ProjectStatus.Draft.ToString(), isRosterLocked = false }),
            RequestedByUserId = _tenantContext.UserId ?? team.GuideUserId ?? Guid.Empty,
            ApprovedByUserId = _tenantContext.UserId,
            ApprovedAtUtc = DateTime.UtcNow
        };
        await _context.ExceptionAuditLogs.AddAsync(excLog);

        var audit = new PlatformAuditLog
        {
            ActorUserId = _tenantContext.UserId,
            Action = "COORDINATOR_PROPOSAL_RETURNED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectTeam",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                teamId = team.Id,
                teamCode = team.TeamCode,
                previousStatus = prevStatus.ToString(),
                newStatus = team.Status.ToString(),
                remarks = remarks.Trim()
            }),
            OccurredAtUtc = DateTime.UtcNow
        };
        await _context.PlatformAuditLogs.AddAsync(audit);
        await _context.SaveChangesAsync();

        return Ok(new { success = true, teamId = team.Id, status = team.Status.ToString(), message = "Proposal returned to student for technical revision." });
    }

    [HttpGet("panels")]
    public async Task<ActionResult<List<VivaPanelDto>>> GetPanels()
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var query = _context.VivaPanels
            .Include(p => p.Evaluators)
                .ThenInclude(e => e.EvaluatorUser)
            .Where(p => p.CollegeId == collegeId && !p.IsDeleted);

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue)
        {
            query = query.Where(p => p.DepartmentId == coordDeptId.Value);
        }

        var panels = await query
            .OrderBy(p => p.ScheduledAtUtc)
            .Select(p => new VivaPanelDto
            {
                Id = p.Id,
                PanelName = p.PanelName,
                ScheduledAtUtc = p.ScheduledAtUtc,
                RoomOrLink = p.RoomOrLink,
                EvaluatorNames = p.Evaluators
                    .Where(e => !e.IsDeleted && e.EvaluatorUser != null)
                    .Select(e => e.EvaluatorUser!.FullName)
                    .ToList()
            })
            .ToListAsync();

        return Ok(panels);
    }

    [HttpPost("panels")]
    public async Task<ActionResult<VivaPanelDto>> SchedulePanel([FromBody] ScheduleVivaPanelRequest request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && request.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Coordinators can only schedule viva panels for their appointed department." });
        }

        if (string.IsNullOrWhiteSpace(request.PanelName))
        {
            return BadRequest(new { message = "Panel name is required." });
        }

        var evaluators = await _context.Users
            .Where(u => request.EvaluatorUserIds.Contains(u.Id) && u.CollegeId == collegeId && !u.IsDeleted)
            .ToListAsync();

        if (evaluators.Count != request.EvaluatorUserIds.Distinct().Count())
        {
            return BadRequest(new { message = "One or more specified evaluators are invalid or belong to another institution." });
        }

        var nonFaculty = evaluators.FirstOrDefault(u => u.Role != UserRole.Faculty && u.Role != UserRole.HOD);
        if (nonFaculty != null)
        {
            return BadRequest(new { message = $"User '{nonFaculty.FullName}' has role '{nonFaculty.Role}' and cannot serve as an academic viva evaluator." });
        }

        var panel = new VivaPanel
        {
            CollegeId = collegeId,
            DepartmentId = request.DepartmentId,
            AcademicTrackId = request.AcademicTrackId,
            PanelName = request.PanelName.Trim(),
            ScheduledAtUtc = request.ScheduledAtUtc,
            RoomOrLink = request.RoomOrLink.Trim()
        };

        foreach (var evaluator in evaluators)
        {
            panel.Evaluators.Add(new VivaPanelEvaluator
            {
                CollegeId = collegeId,
                EvaluatorUserId = evaluator.Id
            });
        }

        await _context.VivaPanels.AddAsync(panel);
        await _context.SaveChangesAsync();

        return Ok(new VivaPanelDto
        {
            Id = panel.Id,
            PanelName = panel.PanelName,
            ScheduledAtUtc = panel.ScheduledAtUtc,
            RoomOrLink = panel.RoomOrLink,
            EvaluatorNames = evaluators.Select(e => e.FullName).ToList()
        });
    }

    [HttpPost("exceptions")]
    public async Task<IActionResult> RequestException([FromBody] CreateExceptionRequest request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var requestedBy = _tenantContext.UserId!.Value;

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && request.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Coordinators can only submit exception requests for their appointed department." });
        }

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == request.ProjectTeamId && t.CollegeId == collegeId && !t.IsDeleted);

        if (team == null)
        {
            return NotFound(new { message = "Project team not found." });
        }

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && team.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Cannot request exceptions for a project team in another department." });
        }

        var exceptionLog = new ExceptionAuditLog
        {
            CollegeId = collegeId,
            DepartmentId = request.DepartmentId,
            ProjectTeamId = request.ProjectTeamId,
            ActionType = request.ActionType,
            TargetUserId = request.TargetUserId,
            Reason = request.Reason.Trim(),
            PreviousValueJson = request.PreviousValueJson,
            NewValueJson = request.NewValueJson,
            RequestedByUserId = requestedBy
        };

        await _context.ExceptionAuditLogs.AddAsync(exceptionLog);
        await _context.SaveChangesAsync();

        return Ok(new { success = true, exceptionId = exceptionLog.Id, status = "PendingHODApproval" });
    }

    [HttpGet("export-marksheet")]
    public async Task<IActionResult> ExportMarksheet([FromQuery] Guid? trackId, CancellationToken cancellationToken)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var targetDeptId = coordDeptId;

        var dept = await _context.Departments
            .Include(d => d.College)
            .FirstOrDefaultAsync(d => (targetDeptId == null || d.Id == targetDeptId.Value) && d.CollegeId == collegeId && !d.IsDeleted, cancellationToken);

        var collegeName = dept?.College?.Name ?? string.Empty;
        var deptName = dept?.Name ?? "Computer Science & Engineering";
        var deptCode = dept?.Code ?? "CSE";

        var query = _context.ProjectTeams
            .Include(t => t.GuideUser)
            .Include(t => t.AcademicTrack)
            .Include(t => t.Members)
                .ThenInclude(m => m.User)
            .Include(t => t.Evaluations)
                .ThenInclude(e => e.IndividualScores)
            .Where(t => t.CollegeId == collegeId && !t.IsDeleted);

        if (!_tenantContext.IsSuperAdmin && targetDeptId.HasValue)
        {
            query = query.Where(t => t.DepartmentId == targetDeptId.Value);
        }

        if (trackId.HasValue) query = query.Where(t => t.AcademicTrackId == trackId.Value);

        var teams = await query.OrderBy(t => t.TeamCode).ToListAsync(cancellationToken);

        var csv = new System.Text.StringBuilder();
        csv.AppendLine("RAJIV GANDHI PROUDYOGIKI VISHWAVIDYALAYA (RGPV) - TABULATION REGISTER");
        csv.AppendLine($"Institution: {collegeName} (Code: INST-MP-0176)");
        csv.AppendLine($"Department: {deptName} | Scheme: RGPV-AICTE-FLEX / CBCS");
        csv.AppendLine("Course: Bachelor of Technology (B.Tech) - Semester 6 | Academic Year: 2025-2026");
        csv.AppendLine("Subject: CS-606 Minor Project [Credits: 4 | 60% Continuous Assessment / 40% External Viva]");
        csv.AppendLine();
        csv.AppendLine("Enrollment_USN,Student_Name,Branch,Semester,Subject_Code,Team_Code,Project_Title,Guide_Name,Shared_Rubric_60,Individual_Score_40,Total_Marks_100,Attainment_Status");

        if (teams.Count > 0 && teams.Any(t => t.Members.Any(m => !m.IsDeleted && m.User != null)))
        {
            foreach (var team in teams)
            {
                var eval = team.Evaluations.OrderByDescending(e => e.LockedAtUtc).FirstOrDefault();
                var shared60 = eval != null ? (int)Math.Round(eval.SharedTotalScore * 0.60m) : 0;
                var guideName = team.GuideUser?.FullName ?? "Unassigned";

                foreach (var member in team.Members.Where(m => !m.IsDeleted && m.User != null))
                {
                    var user = member.User!;
                    var ind = eval?.IndividualScores.FirstOrDefault(s => s.StudentUserId == user.Id);
                    var ind40 = ind != null ? (int)Math.Round(ind.IndividualTotalScore * 0.40m) : 0;
                    var total = eval != null && ind != null ? (int)Math.Round(ind.FinalComputedStudentMark) : (shared60 + ind40);
                    var status = total >= 70 ? "Target Met" : total >= 50 ? "Pass" : (eval != null ? "Remedial" : "Pending Evaluation");

                    csv.AppendLine($"{user.EnrollmentOrEmployeeCode},{user.FullName},{deptCode},6,CS-606,{team.TeamCode},\"{team.Title}\",{guideName},{shared60},{ind40},{total},{status}");
                }
            }
        }

        var csvBytes = System.Text.Encoding.UTF8.GetBytes(csv.ToString());
        return File(csvBytes, "text/csv", $"RGPV_Project_Marks_{deptCode}.csv");
    }

    [HttpGet("project-ideas")]
    public async Task<ActionResult<List<ProjectIdeaItemDto>>> GetProjectIdeas([FromQuery] Guid? trackId)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var query = _context.ProjectIdeas
            .Include(i => i.AcademicTrack)
            .Include(i => i.SubmittedByUser)
            .Include(i => i.ReviewedByUser)
            .Where(i => i.CollegeId == collegeId && !i.IsDeleted);

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue)
        {
            query = query.Where(i => i.DepartmentId == coordDeptId.Value);
        }
        if (trackId.HasValue && trackId.Value != Guid.Empty)
        {
            query = query.Where(i => i.AcademicTrackId == trackId.Value);
        }

        var ideaEntities = await query
            .OrderBy(i => i.Status == ProjectIdeaStatus.PendingApproval ? 0 : 1)
            .ThenByDescending(i => i.CreatedAtUtc)
            .ToListAsync();

        var ideas = ideaEntities.Select(i => new ProjectIdeaItemDto
        {
            Id = i.Id,
            AcademicTrackId = i.AcademicTrackId,
            TrackName = i.AcademicTrack != null ? i.AcademicTrack.Name : string.Empty,
            Title = i.Title,
            ProblemStatement = i.ProblemStatement,
            ProposedSolution = i.ProposedSolution,
            Abstract = i.Abstract,
            DomainTag = i.DomainTag,
            SdgCode = i.SdgCode,
            SecondarySdgCodes = ProjectIdeaCatalog.ParseSdgCsv(i.SecondarySdgCodesCsv),
            Source = i.Source,
            Status = i.Status,
            SubmittedByUserId = i.SubmittedByUserId,
            SubmittedByName = i.SubmittedByUser != null ? i.SubmittedByUser.FullName : string.Empty,
            ReviewedByName = i.ReviewedByUser != null ? i.ReviewedByUser.FullName : null,
            ReviewedAtUtc = i.ReviewedAtUtc,
            ReviewRemarks = i.ReviewRemarks,
            ClaimedByTeamId = i.ClaimedByTeamId,
            CreatedAtUtc = i.CreatedAtUtc
        }).ToList();

        return Ok(ideas);
    }

    [HttpPost("project-ideas")]
    public async Task<ActionResult<ProjectIdeaItemDto>> AddExistingProjectIdea([FromBody] SubmitProjectIdeaRequest request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        if (!coordDeptId.HasValue)
        {
            return BadRequest(new { message = "Coordinator must belong to a department to add approved project ideas." });
        }

        var track = await ResolveIdeaTrackAsync(collegeId, coordDeptId.Value, request.AcademicTrackId);
        if (track == null)
        {
            return BadRequest(new { message = "No active project window found in your department." });
        }

        var existingTitles = await GetExistingIdeaTitlesAsync(collegeId, coordDeptId.Value, track.Id);
        var batchTitles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var (idea, errors) = ValidateAndBuildExistingIdea(request, collegeId, coordDeptId.Value, track.Id, callerId, existingTitles, batchTitles);
        if (idea == null || errors.Count > 0)
        {
            return BadRequest(new { message = errors.FirstOrDefault() ?? "Invalid project idea.", errors });
        }

        var caller = await _context.Users.FirstOrDefaultAsync(u => u.Id == callerId && !u.IsDeleted);
        await _context.ProjectIdeas.AddAsync(idea);
        await _context.PlatformAuditLogs.AddAsync(new PlatformAuditLog
        {
            ActorUserId = callerId,
            ActorEmail = caller?.Email ?? string.Empty,
            Action = "COORDINATOR_EXISTING_IDEA_ADDED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectIdea",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new { ideaId = idea.Id, title = idea.Title, trackId = track.Id }),
            OccurredAtUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();

        return Ok(MapCoordinatorIdeaDto(idea, track.Name, caller?.FullName ?? "Coordinator"));
    }

    [HttpGet("project-ideas/template")]
    public IActionResult DownloadProjectIdeasTemplate()
    {
        using var workbook = new XLWorkbook();
        var ws = workbook.Worksheets.Add("Project Ideas");

        var headers = new[] { "Project Title", "Problem Statement", "Proposed Solution", "Domain", "SDG Goals (Optional)" };
        for (int col = 1; col <= headers.Length; col++)
        {
            var cell = ws.Cell(1, col);
            cell.Value = headers[col - 1];
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#F1F5F9");
        }

        // Sample row so coordinators can see expected format immediately
        ws.Cell(2, 1).Value = "Smart Campus Energy Monitor";
        ws.Cell(2, 2).Value = "Campus buildings consume excess electricity due to unmonitored HVAC and lighting schedules.";
        ws.Cell(2, 3).Value = "Deploy IoT power sensors with a real-time dashboard and automated threshold alerts.";
        ws.Cell(2, 4).Value = "IoT";
        ws.Cell(2, 5).Value = "7, 11";

        ws.Columns().AdjustToContents();

        // Reference sheet listing predefined Domains and UN SDG numbers for easy lookup
        var refWs = workbook.Worksheets.Add("Allowed Domains & SDGs");
        refWs.Cell(1, 1).Value = "Predefined Domains (Required)";
        refWs.Cell(1, 2).Value = "SDG Number";
        refWs.Cell(1, 3).Value = "UN SDG Name (Optional — enter numbers like 4, 9, 11)";
        for (int c = 1; c <= 3; c++)
        {
            refWs.Cell(1, c).Style.Font.Bold = true;
            refWs.Cell(1, c).Style.Fill.BackgroundColor = XLColor.FromHtml("#F1F5F9");
        }
        for (int i = 0; i < ProjectIdeaCatalog.PredefinedDomains.Count; i++)
        {
            refWs.Cell(i + 2, 1).Value = ProjectIdeaCatalog.PredefinedDomains[i];
        }
        for (int i = 0; i < ProjectIdeaCatalog.OfficialSdgs.Count; i++)
        {
            var sdg = ProjectIdeaCatalog.OfficialSdgs[i];
            refWs.Cell(i + 2, 2).Value = sdg.Number;
            refWs.Cell(i + 2, 3).Value = sdg.DisplayLabel;
        }
        refWs.Columns().AdjustToContents();

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return File(
            stream.ToArray(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Project_Ideas_Template.xlsx");
    }

    [HttpPost("project-ideas/bulk-preview")]
    public async Task<ActionResult<BulkIdeaPreviewResponse>> PreviewBulkProjectIdeas(IFormFile file, [FromQuery] Guid? trackId)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });
        if (!coordDeptId.HasValue) return BadRequest(new { message = "Coordinator must belong to a department." });

        if (file == null || file.Length == 0)
        {
            return BadRequest(new { message = "Please upload a non-empty Excel (.xlsx) file." });
        }
        if (file.Length > 5 * 1024 * 1024)
        {
            return BadRequest(new { message = "Excel file size cannot exceed 5 MB." });
        }
        if (!file.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "Only .xlsx Excel files are supported. Please use the provided template." });
        }

        var track = await ResolveIdeaTrackAsync(collegeId, coordDeptId.Value, trackId);
        if (track == null)
        {
            return BadRequest(new { message = "No active project window found in your department." });
        }

        var existingTitles = await GetExistingIdeaTitlesAsync(collegeId, coordDeptId.Value, track.Id);
        var batchTitles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var previewRows = new List<BulkIdeaPreviewRowDto>();

        try
        {
            using var stream = file.OpenReadStream();
            using var workbook = new XLWorkbook(stream);
            var ws = workbook.Worksheets.FirstOrDefault();
            if (ws == null)
            {
                return BadRequest(new { message = "The uploaded Excel workbook contains no worksheets." });
            }

            // Verify expected header columns (4 required columns + optional 5th SDG Goals column for backward compatibility)
            var expectedHeaders = new[] { "Project Title", "Problem Statement", "Proposed Solution", "Domain" };
            for (int col = 1; col <= expectedHeaders.Length; col++)
            {
                var actual = ws.Cell(1, col).GetString().Trim();
                if (!string.Equals(actual, expectedHeaders[col - 1], StringComparison.OrdinalIgnoreCase))
                {
                    return BadRequest(new { message = $"Invalid template header in column {col}: expected '{expectedHeaders[col - 1]}', found '{actual}'. Please use the Download Excel Template option." });
                }
            }

            var col5Header = ws.Cell(1, 5).GetString().Trim();
            var hasSdgColumn = !string.IsNullOrWhiteSpace(col5Header);
            if (hasSdgColumn &&
                !col5Header.StartsWith("SDG", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = $"Invalid template header in column 5: expected 'SDG Goals (Optional)', found '{col5Header}'. Please use the Download Excel Template option." });
            }

            var lastRow = ws.LastRowUsed()?.RowNumber() ?? 1;
            for (int rowNum = 2; rowNum <= lastRow; rowNum++)
            {
                var title = ws.Cell(rowNum, 1).GetString().Trim();
                var problem = ws.Cell(rowNum, 2).GetString().Trim();
                var solution = ws.Cell(rowNum, 3).GetString().Trim();
                var domain = ws.Cell(rowNum, 4).GetString().Trim();
                var sdgCell = hasSdgColumn ? ws.Cell(rowNum, 5).GetString().Trim() : string.Empty;

                // Skip completely blank trailing rows
                if (string.IsNullOrWhiteSpace(title) &&
                    string.IsNullOrWhiteSpace(problem) &&
                    string.IsNullOrWhiteSpace(solution) &&
                    string.IsNullOrWhiteSpace(domain) &&
                    string.IsNullOrWhiteSpace(sdgCell))
                {
                    continue;
                }

                var (primarySdg, secondarySdgs, sdgErrors) = ProjectIdeaCatalog.ParseBulkSdgCell(sdgCell);
                var req = new SubmitProjectIdeaRequest
                {
                    AcademicTrackId = track.Id,
                    Title = title,
                    ProblemStatement = problem,
                    ProposedSolution = solution,
                    DomainTag = domain,
                    SdgCode = primarySdg,
                    SecondarySdgCodes = secondarySdgs
                };

                var (builtIdea, errors) = ValidateAndBuildExistingIdea(req, collegeId, coordDeptId.Value, track.Id, Guid.Empty, existingTitles, batchTitles);
                if (sdgErrors.Count > 0)
                {
                    errors.AddRange(sdgErrors);
                }

                previewRows.Add(new BulkIdeaPreviewRowDto
                {
                    RowNumber = rowNum,
                    Title = title,
                    ProblemStatement = problem,
                    ProposedSolution = solution,
                    DomainTag = builtIdea?.DomainTag ?? domain,
                    SdgCode = primarySdg,
                    SecondarySdgCodes = secondarySdgs,
                    IsValid = errors.Count == 0,
                    Errors = errors
                });
            }
        }
        catch (Exception ex) when (ex is InvalidDataException or IOException or FormatException)
        {
            return BadRequest(new { message = "Could not read the Excel file. Please ensure it is a valid .xlsx workbook." });
        }

        if (previewRows.Count == 0)
        {
            return BadRequest(new { message = "No project idea rows were found in the uploaded file." });
        }

        var validCount = previewRows.Count(r => r.IsValid);
        return Ok(new BulkIdeaPreviewResponse
        {
            TotalRows = previewRows.Count,
            ValidRows = validCount,
            InvalidRows = previewRows.Count - validCount,
            Rows = previewRows
        });
    }

    [HttpPost("project-ideas/bulk")]
    public async Task<ActionResult<List<ProjectIdeaItemDto>>> BulkImportProjectIdeas([FromBody] BulkImportProjectIdeasRequest request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });
        if (!coordDeptId.HasValue) return BadRequest(new { message = "Coordinator must belong to a department." });

        if (request?.Ideas == null || request.Ideas.Count == 0)
        {
            return BadRequest(new { message = "At least one project idea is required for bulk import." });
        }
        if (request.Ideas.Count > 200)
        {
            return BadRequest(new { message = "Bulk import is limited to 200 ideas per batch." });
        }

        var track = await ResolveIdeaTrackAsync(collegeId, coordDeptId.Value, request.AcademicTrackId);
        if (track == null)
        {
            return BadRequest(new { message = "No active project window found in your department." });
        }

        var existingTitles = await GetExistingIdeaTitlesAsync(collegeId, coordDeptId.Value, track.Id);
        var batchTitles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var builtIdeas = new List<ProjectIdea>();
        var rowErrors = new List<string>();

        for (int i = 0; i < request.Ideas.Count; i++)
        {
            var (idea, errors) = ValidateAndBuildExistingIdea(
                request.Ideas[i], collegeId, coordDeptId.Value, track.Id, callerId, existingTitles, batchTitles);
            if (idea == null || errors.Count > 0)
            {
                rowErrors.Add($"Row {i + 1}: {string.Join("; ", errors)}");
            }
            else
            {
                builtIdeas.Add(idea);
            }
        }

        if (rowErrors.Count > 0)
        {
            return BadRequest(new
            {
                message = $"Import blocked: {rowErrors.Count} row(s) contain validation or duplicate errors.",
                errors = rowErrors
            });
        }

        var caller = await _context.Users.FirstOrDefaultAsync(u => u.Id == callerId && !u.IsDeleted);
        await _context.ProjectIdeas.AddRangeAsync(builtIdeas);
        await _context.PlatformAuditLogs.AddAsync(new PlatformAuditLog
        {
            ActorUserId = callerId,
            ActorEmail = caller?.Email ?? string.Empty,
            Action = "COORDINATOR_BULK_IDEAS_ADDED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectIdea",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                trackId = track.Id,
                importedCount = builtIdeas.Count,
                ideaIds = builtIdeas.Select(b => b.Id).ToList()
            }),
            OccurredAtUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();

        var callerName = caller?.FullName ?? "Coordinator";
        return Ok(builtIdeas.Select(i => MapCoordinatorIdeaDto(i, track.Name, callerName)).ToList());
    }

    private async Task<AcademicTrack?> ResolveIdeaTrackAsync(Guid collegeId, Guid deptId, Guid? requestedTrackId)
    {
        if (requestedTrackId.HasValue && requestedTrackId.Value != Guid.Empty)
        {
            return await _context.AcademicTracks.FirstOrDefaultAsync(t =>
                t.Id == requestedTrackId.Value &&
                t.CollegeId == collegeId &&
                t.DepartmentId == deptId &&
                !t.IsDeleted);
        }

        return await _context.AcademicTracks
            .Where(t => t.CollegeId == collegeId &&
                        t.DepartmentId == deptId &&
                        t.Status == AcademicTrackStatus.Open &&
                        t.IsActive &&
                        !t.IsDeleted)
            .OrderByDescending(t => t.CreatedAtUtc)
            .FirstOrDefaultAsync();
    }

    private async Task<HashSet<string>> GetExistingIdeaTitlesAsync(Guid collegeId, Guid deptId, Guid trackId)
    {
        var titles = await _context.ProjectIdeas
            .Where(i => i.CollegeId == collegeId && i.DepartmentId == deptId && i.AcademicTrackId == trackId && !i.IsDeleted)
            .Select(i => i.Title)
            .ToListAsync();
        return new HashSet<string>(titles.Select(t => t.Trim()), StringComparer.OrdinalIgnoreCase);
    }

    private static (ProjectIdea? Idea, List<string> Errors) ValidateAndBuildExistingIdea(
        SubmitProjectIdeaRequest request,
        Guid collegeId,
        Guid deptId,
        Guid trackId,
        Guid callerId,
        HashSet<string> existingTitlesInDb,
        HashSet<string> batchTitles)
    {
        var errors = new List<string>();
        var title = request.Title?.Trim() ?? string.Empty;
        var problem = request.ProblemStatement?.Trim() ?? string.Empty;
        var solution = request.ProposedSolution?.Trim() ?? string.Empty;
        var rawAbstract = request.Abstract?.Trim() ?? string.Empty;
        var domain = request.DomainTag?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(title) || title.Length < 5)
        {
            errors.Add("Project Title must be at least 5 characters.");
        }
        else if (title.Length > 200)
        {
            errors.Add("Project Title cannot exceed 200 characters.");
        }
        else if (existingTitlesInDb.Contains(title))
        {
            errors.Add($"Duplicate title '{title}' already exists in this project window.");
        }
        else if (!batchTitles.Add(title))
        {
            errors.Add($"Duplicate title '{title}' appears multiple times in the upload.");
        }

        // Structured 5-field validation (supports legacy Abstract-only callers only if neither ProblemStatement nor ProposedSolution is provided)
        bool hasStructuredFields = !string.IsNullOrEmpty(problem) || !string.IsNullOrEmpty(solution) || string.IsNullOrEmpty(rawAbstract);
        string composedAbstract;
        if (hasStructuredFields)
        {
            if (string.IsNullOrWhiteSpace(problem) || problem.Length < 10)
            {
                errors.Add("Problem Statement must be at least 10 characters.");
            }
            else if (problem.Length > 1500)
            {
                errors.Add("Problem Statement cannot exceed 1500 characters.");
            }

            if (string.IsNullOrWhiteSpace(solution) || solution.Length < 10)
            {
                errors.Add("Proposed Solution must be at least 10 characters.");
            }
            else if (solution.Length > 1500)
            {
                errors.Add("Proposed Solution cannot exceed 1500 characters.");
            }

            composedAbstract = $"Problem Statement: {problem}\n\nProposed Solution: {solution}";
        }
        else
        {
            if (rawAbstract.Length < 20)
            {
                errors.Add("Description must be at least 20 characters.");
            }
            composedAbstract = rawAbstract;
        }

        var canonicalDomain = ProjectIdeaCatalog.NormalizeDomain(domain);
        if (canonicalDomain == null)
        {
            errors.Add("Domain must be selected from the predefined project domains.");
        }

        var (primarySdg, secondarySdgs, sdgErrors) = ProjectIdeaCatalog.ValidateSdgSelection(
            request.SdgCode,
            request.SecondarySdgCodes);
        if (sdgErrors.Count > 0)
        {
            errors.AddRange(sdgErrors);
        }

        if (errors.Count > 0)
        {
            return (null, errors);
        }

        var idea = new ProjectIdea
        {
            CollegeId = collegeId,
            DepartmentId = deptId,
            AcademicTrackId = trackId,
            Title = title,
            ProblemStatement = problem,
            ProposedSolution = solution,
            Abstract = composedAbstract,
            DomainTag = canonicalDomain!,
            SdgCode = primarySdg,
            SecondarySdgCodesCsv = secondarySdgs.Count > 0 ? string.Join(",", secondarySdgs) : null,
            Source = ProjectIdeaSource.Existing,
            Status = ProjectIdeaStatus.Approved,
            SubmittedByUserId = callerId,
            ReviewedByUserId = callerId,
            ReviewedAtUtc = DateTime.UtcNow
        };

        return (idea, errors);
    }

    private static ProjectIdeaItemDto MapCoordinatorIdeaDto(ProjectIdea idea, string trackName, string callerName) => new()
    {
        Id = idea.Id,
        AcademicTrackId = idea.AcademicTrackId,
        TrackName = trackName,
        Title = idea.Title,
        ProblemStatement = idea.ProblemStatement,
        ProposedSolution = idea.ProposedSolution,
        Abstract = idea.Abstract,
        DomainTag = idea.DomainTag,
        SdgCode = idea.SdgCode,
        SecondarySdgCodes = ProjectIdeaCatalog.ParseSdgCsv(idea.SecondarySdgCodesCsv),
        Source = idea.Source,
        Status = idea.Status,
        SubmittedByUserId = idea.SubmittedByUserId,
        SubmittedByName = callerName,
        ReviewedByName = callerName,
        ReviewedAtUtc = idea.ReviewedAtUtc,
        CreatedAtUtc = idea.CreatedAtUtc
    };

    [HttpPost("project-ideas/{ideaId}/review")]
    public async Task<IActionResult> ReviewProjectIdea(Guid ideaId, [FromBody] ReviewProjectIdeaRequest request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var idea = await _context.ProjectIdeas
            .FirstOrDefaultAsync(i => i.Id == ideaId && i.CollegeId == collegeId && !i.IsDeleted);
        if (idea == null) return NotFound(new { message = "Project idea not found." });

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && idea.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "You can only review ideas within your department." });
        }

        if (idea.Status != ProjectIdeaStatus.PendingApproval)
        {
            return BadRequest(new { message = $"Only ideas in PendingApproval status can be reviewed. Current status is {idea.Status}." });
        }

        if (!request.IsApproved && (string.IsNullOrWhiteSpace(request.Remarks) || request.Remarks.Trim().Length < 5))
        {
            return BadRequest(new { message = "Remarks of at least 5 characters are required when requesting revisions." });
        }

        idea.Status = request.IsApproved ? ProjectIdeaStatus.Approved : ProjectIdeaStatus.RevisionRequested;
        idea.ReviewedByUserId = callerId;
        idea.ReviewedAtUtc = DateTime.UtcNow;
        idea.ReviewRemarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim();

        await _context.PlatformAuditLogs.AddAsync(new PlatformAuditLog
        {
            ActorUserId = callerId,
            Action = request.IsApproved ? "COORDINATOR_IDEA_APPROVED" : "COORDINATOR_IDEA_REVISION_REQUESTED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectIdea",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new { ideaId = idea.Id, status = idea.Status.ToString(), remarks = idea.ReviewRemarks }),
            OccurredAtUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, ideaId = idea.Id, status = idea.Status.ToString() });
    }

    [HttpPost("teams/{teamId}/approve")]
    public async Task<IActionResult> ApproveTeam(Guid teamId)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var team = await _context.ProjectTeams
            .Include(t => t.AcademicTrack)
            .Include(t => t.Members)
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted);
        if (team == null) return NotFound(new { message = "Team not found." });

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && team.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Project Coordinators are restricted to approving teams within their appointed department." });
        }

        if (team.Status != ProjectStatus.PendingCoordinator)
        {
            return BadRequest(new { message = $"Only teams in PendingCoordinator status can be approved. Current status is {team.Status}." });
        }

        var (minSize, _) = StudentController.ResolveTrackCapacity(team.AcademicTrack);
        var activeMemberCount = team.Members.Count(m => m.IsActive && !m.IsDeleted);
        if (activeMemberCount < minSize)
        {
            return BadRequest(new { message = $"Cannot approve team: it has {activeMemberCount} member(s), but the track requires at least {minSize} members." });
        }

        var autoAssignedGuide = false;
        if (!team.GuideUserId.HasValue &&
            team.PreferredGuideUserId.HasValue &&
            team.GuidePreferenceStatus == GuidePreferenceStatus.Accepted)
        {
            team.GuideUserId = team.PreferredGuideUserId.Value;
            team.GuideAllocatedAtUtc = DateTime.UtcNow;
            team.GuideAllocatedByUserId = callerId;
            team.GuidePreferenceStatus = GuidePreferenceStatus.Allocated;
            team.GuideAllocationRemarks = "Auto-assigned from guide pre-approval on team confirmation.";
            autoAssignedGuide = true;
        }

        if (!team.GuideUserId.HasValue)
        {
            return BadRequest(new { message = "Please assign a Faculty Guide before approving this team." });
        }

        var prevStatus = team.Status;
        team.Status = ProjectStatus.ActiveBuild;
        team.IsRosterLocked = true;

        await _context.PlatformAuditLogs.AddAsync(new PlatformAuditLog
        {
            ActorUserId = callerId,
            Action = "COORDINATOR_TEAM_APPROVED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectTeam",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                teamId = team.Id,
                teamCode = team.TeamCode,
                previousStatus = prevStatus.ToString(),
                newStatus = team.Status.ToString(),
                autoAssignedGuide,
                guideUserId = team.GuideUserId
            }),
            OccurredAtUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new
        {
            success = true,
            teamId = team.Id,
            status = team.Status.ToString(),
            autoAssignedGuide,
            guideUserId = team.GuideUserId,
            message = autoAssignedGuide
                ? "Team approved and pre-accepted faculty guide assigned. Project lifecycle is now active."
                : "Team approved. Project lifecycle is now active."
        });
    }

    [HttpPost("teams/{teamId}/return")]
    public async Task<IActionResult> ReturnTeam(Guid teamId, [FromBody] ReturnProposalRequest? request)
    {
        var collegeId = _tenantContext.CollegeId!.Value;
        var callerId = _tenantContext.UserId!.Value;
        var (coordDeptId, deptError) = await ResolveCoordinatorDepartmentAsync();
        if (deptError != null) return StatusCode(StatusCodes.Status403Forbidden, new { message = deptError });

        var team = await _context.ProjectTeams
            .FirstOrDefaultAsync(t => t.Id == teamId && t.CollegeId == collegeId && !t.IsDeleted);
        if (team == null) return NotFound(new { message = "Team not found." });

        if (!_tenantContext.IsSuperAdmin && coordDeptId.HasValue && team.DepartmentId != coordDeptId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Project Coordinators are restricted to returning teams within their appointed department." });
        }

        if (team.Status != ProjectStatus.PendingCoordinator)
        {
            return BadRequest(new { message = $"Only teams in PendingCoordinator status can be returned. Current status is {team.Status}." });
        }

        var remarks = request?.Remarks ?? request?.Reason ?? "Returned for revision by Project Coordinator";
        var prevStatus = team.Status;
        team.Status = ProjectStatus.Draft;
        team.IsRosterLocked = false;

        await _context.PlatformAuditLogs.AddAsync(new PlatformAuditLog
        {
            ActorUserId = callerId,
            Action = "COORDINATOR_TEAM_RETURNED",
            TargetTenantId = collegeId,
            TargetEntity = "ProjectTeam",
            MetadataJson = System.Text.Json.JsonSerializer.Serialize(new
            {
                teamId = team.Id,
                teamCode = team.TeamCode,
                previousStatus = prevStatus.ToString(),
                newStatus = team.Status.ToString(),
                remarks
            }),
            OccurredAtUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new { success = true, teamId = team.Id, status = team.Status.ToString(), remarks });
    }
}
