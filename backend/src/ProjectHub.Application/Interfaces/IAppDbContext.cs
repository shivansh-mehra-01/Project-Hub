using Microsoft.EntityFrameworkCore;
using ProjectHub.Domain.Entities;
using ProjectHub.Domain.Entities.Master;

namespace ProjectHub.Application.Interfaces;

/// <summary>
/// Application database abstraction for DbContext operations.
/// </summary>
public interface IAppDbContext
{
    // Platform Root & Master Catalog Entities
    DbSet<CollegeTenant> CollegeTenants { get; }
    DbSet<MasterSdgCatalog> MasterSdgCatalogs { get; }
    DbSet<PlatformAuditLog> PlatformAuditLogs { get; }
    DbSet<PlatformAnnouncement> PlatformAnnouncements { get; }
    DbSet<EmailOutboxMessage> EmailOutboxMessages { get; }
    DbSet<SupportTicket> SupportTickets { get; }
    DbSet<SupportTicketMessage> SupportTicketMessages { get; }
    DbSet<MasterUniversity> MasterUniversities { get; }
    DbSet<MasterCurriculumScheme> MasterCurriculumSchemes { get; }
    DbSet<MasterProgram> MasterPrograms { get; }
    DbSet<MasterBranch> MasterBranches { get; }
    DbSet<MasterSubjectTemplate> MasterSubjectTemplates { get; }

    // Campus Tenant Entities
    DbSet<Department> Departments { get; }
    DbSet<UserAccount> Users { get; }
    DbSet<UserSession> UserSessions { get; }
    DbSet<RefreshTokenRecord> RefreshTokenRecords { get; }
    DbSet<DeviceToken> DeviceTokens { get; }
    DbSet<AcademicTrack> AcademicTracks { get; }
    DbSet<ProjectTeam> ProjectTeams { get; }
    DbSet<TeamMember> TeamMembers { get; }
    DbSet<TeamJoinRequest> TeamJoinRequests { get; }
    DbSet<SprintTask> SprintTasks { get; }
    DbSet<ProjectMilestone> ProjectMilestones { get; }
    DbSet<MilestoneReviewHistory> MilestoneReviewHistories { get; }
    DbSet<ProjectReportSubmission> ProjectReportSubmissions { get; }
    DbSet<SubmissionReviewHistory> SubmissionReviewHistories { get; }
    DbSet<TeamArtifact> TeamArtifacts { get; }
    DbSet<WeeklyLogbook> WeeklyLogbooks { get; }
    DbSet<VivaEvaluation> VivaEvaluations { get; }
    DbSet<IndividualStudentScore> IndividualStudentScores { get; }
    DbSet<TeamVivaDefenseSchedule> TeamVivaDefenseSchedules { get; }
    DbSet<EvaluationRubric> EvaluationRubrics { get; }
    DbSet<EvaluationRubricCriterion> EvaluationRubricCriteria { get; }
    DbSet<ExceptionAuditLog> ExceptionAuditLogs { get; }
    DbSet<ProjectClosureRecord> ProjectClosureRecords { get; }
    DbSet<StudentAcademicRecord> StudentAcademicRecords { get; }

    // Dynamic Multi-Level Academic Hierarchy Entities
    DbSet<AcademicSession> AcademicSessions { get; }
    DbSet<CourseProgram> CoursePrograms { get; }
    DbSet<CurriculumScheme> CurriculumSchemes { get; }
    DbSet<SemesterTerm> SemesterTerms { get; }
    DbSet<SubjectOffering> SubjectOfferings { get; }
    DbSet<StudentAcademicEnrollment> StudentAcademicEnrollments { get; }

    // Engineering Project Evaluation Workflow Entities
    DbSet<EvaluationPlan> EvaluationPlans { get; }
    DbSet<EvaluationPlanVersion> EvaluationPlanVersions { get; }
    DbSet<EvaluationStageConfig> EvaluationStageConfigs { get; }
    DbSet<StageDependency> StageDependencies { get; }
    DbSet<FlexibleRequirementGroup> FlexibleRequirementGroups { get; }
    DbSet<EvaluationRequirement> EvaluationRequirements { get; }
    DbSet<EvaluationStageRubricCriterion> EvaluationStageRubricCriteria { get; }
    DbSet<TeamStageProgress> TeamStageProgresses { get; }
    DbSet<TeamArtifactSelection> TeamArtifactSelections { get; }
    DbSet<RequirementSubmission> RequirementSubmissions { get; }
    DbSet<RequirementSubmissionVersion> RequirementSubmissionVersions { get; }
    DbSet<EvaluationAdjustmentRequest> EvaluationAdjustmentRequests { get; }
    DbSet<TeamStageEvaluationRecord> TeamStageEvaluationRecords { get; }
    DbSet<EvaluationScheduleEntry> EvaluationScheduleEntries { get; }
    DbSet<EvaluationAuditLog> EvaluationAuditLogs { get; }
    DbSet<TeamRequirementOverride> TeamRequirementOverrides { get; }

    // Clean Evaluation & Marking System Entities
    DbSet<EvalPlan> EvalPlans { get; }
    DbSet<EvalStage> EvalStages { get; }
    DbSet<EvalItem> EvalItems { get; }
    DbSet<EvalSubmissionSlot> EvalSubmissionSlots { get; }
    DbSet<EvalSubmission> EvalSubmissions { get; }
    DbSet<EvalScore> EvalScores { get; }
    DbSet<EvalScoreAudit> EvalScoreAudits { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
