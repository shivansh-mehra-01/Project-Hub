using Microsoft.EntityFrameworkCore;
using ProjectHub.Application.Interfaces;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Enums;
using ProjectHub.Infrastructure.Persistence;

namespace ProjectHub.Infrastructure.Services.Evaluation;

/// <summary>
/// Centralized department- and track-scoped authorization for the Engineering Project Evaluation module.
/// Enforces HOD = All Coordinator Permissions + Departmental Admin Authority, and scoped Coordinator delegation.
/// </summary>
public class EvaluationAuthorizationService
{
    private readonly ProjectHubDbContext _context;
    private readonly ITenantContext _tenantContext;

    public EvaluationAuthorizationService(ProjectHubDbContext context, ITenantContext tenantContext)
    {
        _context = context;
        _tenantContext = tenantContext;
    }

    public async Task<bool> CanAdministerTrackAsync(Guid collegeId, AcademicTrack track, Guid callerId, CancellationToken ct)
    {
        if (_tenantContext.IsSuperAdmin || _tenantContext.Role == UserRole.CollegeAdmin)
            return true;

        var caller = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == callerId && u.CollegeId == collegeId && !u.IsDeleted && u.IsActive, ct);
        if (caller == null) return false;

        // HOD: Primary departmental authority. Never requires CoordinatorUserId == callerId.
        if (caller.Role == UserRole.HOD)
        {
            return track.DepartmentId == null || caller.DepartmentId == track.DepartmentId;
        }

        // Coordinator: Delegated authority strictly within assigned track and department.
        if (caller.Role == UserRole.Faculty && (_tenantContext.IsProjectCoordinator || caller.IsProjectCoordinator))
        {
            return track.CoordinatorUserId == callerId &&
                   (track.DepartmentId == null || caller.DepartmentId == track.DepartmentId);
        }

        return false;
    }

    public async Task<bool> IsAuthorizedHodAsync(Guid collegeId, Guid? departmentId, Guid callerId, CancellationToken ct)
    {
        if (_tenantContext.IsSuperAdmin || _tenantContext.Role == UserRole.CollegeAdmin)
            return true;

        var caller = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == callerId && u.CollegeId == collegeId && !u.IsDeleted && u.IsActive, ct);

        return caller != null && caller.Role == UserRole.HOD && (departmentId == null || caller.DepartmentId == departmentId);
    }

    public async Task<bool> CanViewTeamEvaluationAsync(Guid collegeId, ProjectTeam team, Guid callerId, CancellationToken ct)
    {
        if (team.GuideUserId == callerId) return true;

        var isMember = await _context.TeamMembers
            .AnyAsync(m => m.CollegeId == collegeId && m.ProjectTeamId == team.Id && m.UserId == callerId && !m.IsDeleted, ct);
        if (isMember) return true;

        var track = await _context.AcademicTracks
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track != null && await CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return true;
        if (track == null && await IsAuthorizedHodAsync(collegeId, team.DepartmentId, callerId, ct))
            return true;

        // Evaluator assigned on VivaPanel for this department (excluding team's own guide)
        if (team.GuideUserId != callerId)
        {
            var isPanelEvaluator = await _context.VivaPanelEvaluators
                .Include(e => e.VivaPanel)
                .AnyAsync(e => e.CollegeId == collegeId &&
                               e.EvaluatorUserId == callerId &&
                               !e.IsDeleted &&
                               e.VivaPanel != null &&
                               !e.VivaPanel.IsDeleted &&
                               e.VivaPanel.DepartmentId == team.DepartmentId, ct);
            if (isPanelEvaluator) return true;
        }

        // Evaluator explicitly scheduled for this team/stage
        var isScheduledEvaluator = await _context.EvaluationScheduleEntries
            .AnyAsync(s => s.CollegeId == collegeId &&
                           (s.ProjectTeamId == team.Id || (s.ProjectTeamId == null && s.AcademicTrackId == team.AcademicTrackId)) &&
                           !s.IsDeleted &&
                           s.AssignedEvaluatorIdsJson.Contains(callerId.ToString()), ct);

        return isScheduledEvaluator;
    }

    public async Task<bool> CanReviewTeamRequirementAsync(
        Guid collegeId,
        ProjectTeam team,
        EvaluationReviewerRole reviewerRole,
        Guid callerId,
        CancellationToken ct)
    {
        var track = await _context.AcademicTracks
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track != null && await CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return true;

        if (reviewerRole == EvaluationReviewerRole.FacultyGuide)
        {
            return team.GuideUserId == callerId;
        }

        if (reviewerRole == EvaluationReviewerRole.VivaPanel || reviewerRole == EvaluationReviewerRole.AssignedEvaluator)
        {
            if (team.GuideUserId == callerId) return false;
            return await CanViewTeamEvaluationAsync(collegeId, team, callerId, ct);
        }

        return false;
    }

    public async Task<bool> CanScoreStageAsync(
        Guid collegeId,
        ProjectTeam team,
        EvaluationStageConfig stage,
        Guid callerId,
        CancellationToken ct)
    {
        var track = await _context.AcademicTracks
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == team.AcademicTrackId && t.CollegeId == collegeId && !t.IsDeleted, ct);
        if (track != null && await CanAdministerTrackAsync(collegeId, track, callerId, ct))
            return true;

        if (stage.EvaluatorType == PhaseEvaluatorType.FacultyGuide)
        {
            return team.GuideUserId == callerId;
        }

        if (team.GuideUserId == callerId) return false;

        var isPanelEvaluator = await _context.VivaPanelEvaluators
            .Include(e => e.VivaPanel)
            .AnyAsync(e => e.CollegeId == collegeId &&
                           e.EvaluatorUserId == callerId &&
                           !e.IsDeleted &&
                           e.VivaPanel != null &&
                           !e.VivaPanel.IsDeleted &&
                           e.VivaPanel.DepartmentId == team.DepartmentId, ct);
        if (isPanelEvaluator) return true;

        return await _context.EvaluationScheduleEntries
            .AnyAsync(s => s.CollegeId == collegeId &&
                           s.StageConfigId == stage.Id &&
                           (s.ProjectTeamId == team.Id || s.ProjectTeamId == null) &&
                           !s.IsDeleted &&
                           s.AssignedEvaluatorIdsJson.Contains(callerId.ToString()), ct);
    }

    public string GetEffectiveRoleLabel(AcademicTrack? track, Guid callerId)
    {
        if (_tenantContext.IsSuperAdmin) return "SuperAdmin";
        if (_tenantContext.Role == UserRole.CollegeAdmin) return "CollegeAdmin";
        if (_tenantContext.Role == UserRole.HOD) return "HOD";
        if (_tenantContext.Role == UserRole.Student) return "Student";
        if (_tenantContext.IsProjectCoordinator || (track != null && track.CoordinatorUserId == callerId))
            return "Coordinator";
        return "Faculty";
    }
}
