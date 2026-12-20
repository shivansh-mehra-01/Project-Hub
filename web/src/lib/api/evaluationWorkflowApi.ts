import { apiClient } from "./apiClient";

export interface EvaluationStageRubricCriterionDto {
  id?: string;
  orderIndex: number;
  title: string;
  description?: string | null;
  maxMarks: number;
  scoringType: "Team" | "Individual";
}

export interface FlexibleRequirementGroupDto {
  id?: string;
  name: string;
  description?: string | null;
  maxMarks: number;
  minRequiredSelections: number;
  maxAllowedSelections: number;
  marksPerArtifact: number;
  availableOptions: string[];
  allowCustomArtifacts: boolean;
  allowAlternatives: boolean;
  allowExemptions: boolean;
  requireSelectionApproval: boolean;
  blocksNextStage: boolean;
  reviewerRole: string;
  evaluationMethod: string;
}

export interface EvaluationRequirementDto {
  id?: string;
  flexibleGroupId?: string | null;
  orderIndex: number;
  title: string;
  description?: string | null;
  instructions?: string | null;
  requirementType: string;
  evaluationMethod: string;
  maxMarks: number;
  isMandatory: boolean;
  blocksNextStage: boolean;
  conditionalApplicabilityRule?: string | null;
  allowedFormats: string;
  maxFileSizeBytes: number;
  maxFileCount: number;
  allowFileSubmission: boolean;
  allowUrlSubmission: boolean;
  allowTextSubmission: boolean;
  allowExistingDeliverableRef: boolean;
  reviewerRole: string;
  evaluatorRole: string;
  assessmentScope: string;
  openingDateUtc?: string | null;
  deadlineUtc?: string | null;
  allowResubmission: boolean;
  allowAlternativeSubmission: boolean;
  allowExemption: boolean;
}

export interface StageDependencyDto {
  id?: string;
  stageConfigId?: string;
  stageOrderIndex?: number | null;
  dependencyType: string;
  prerequisiteStageConfigId?: string | null;
  prerequisiteStageOrderIndex?: number | null;
  prerequisiteRequirementId?: string | null;
  prerequisiteGroupId?: string | null;
  minimumMarks?: number | null;
  unlockDateUtc?: string | null;
  isBlocking: boolean;
  description?: string | null;
}

export interface EvaluationStageConfigDto {
  id?: string;
  orderIndex: number;
  title: string;
  description?: string | null;
  instructions?: string | null;
  stageType: string;
  evaluatorType: "FacultyGuide" | "VivaPanel";
  reviewerRole: string;
  isGraded: boolean;
  maxMarks: number;
  assessmentScope: string;
  implementationTargetPct?: number | null;
  startDateUtc?: string | null;
  submissionDeadlineUtc?: string | null;
  evaluationDateUtc?: string | null;
  lateSubmissionPolicy: string;
  allowResubmission: boolean;
  allowReopening: boolean;
  exemptionPolicy: string;
  multiEvaluatorPolicy: string;
  requirements: EvaluationRequirementDto[];
  flexibleGroups: FlexibleRequirementGroupDto[];
  rubricCriteria: EvaluationStageRubricCriterionDto[];
}

export interface EvaluationPlanVersionDto {
  id: string;
  versionNumber: number;
  status: "Draft" | "Published" | "Archived" | "Uninitialized";
  changeSummary?: string | null;
  stages: EvaluationStageConfigDto[];
  dependencies: StageDependencyDto[];
}

export interface EvaluationPlanVersionSummaryDto {
  id: string;
  versionNumber: number;
  status: "Draft" | "Published" | "Archived" | "Uninitialized";
  changeSummary?: string | null;
  publishedAtUtc?: string | null;
  createdByRole: string;
}

export interface EvaluationPlanDetailDto {
  id: string;
  departmentId: string;
  academicTrackId: string;
  trackName: string;
  academicYear: string;
  semesterName?: string | null;
  title: string;
  description?: string | null;
  templateKey: string;
  status: "Draft" | "Published" | "Archived" | "Uninitialized";
  currentVersionNumber: number;
  publishedVersionId?: string | null;
  declaredMaxMarks: number;
  roundingPolicy: string;
  resultsPublished: boolean;
  resultsPublishedAtUtc?: string | null;
  activeVersion: EvaluationPlanVersionDto;
  versions: EvaluationPlanVersionSummaryDto[];
}

export interface SaveEvaluationPlanRequest {
  title: string;
  description?: string | null;
  templateKey: string;
  declaredMaxMarks: number;
  roundingPolicy: string;
  changeSummary?: string | null;
  stages: EvaluationStageConfigDto[];
  dependencies: StageDependencyDto[];
}

export interface PlanValidationResultDto {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface PlanAmendmentImpactDto {
  affectedTeamsCount: number;
  existingSubmissionsCount: number;
  finalizedMarksCount: number;
  notes: string[];
}

export interface RequirementSubmissionVersionDto {
  id: string;
  versionNumber: number;
  submissionKind: "File" | "Url" | "Text" | "ExistingDeliverable";
  fileName?: string | null;
  fileSizeBytes?: number | null;
  externalUrl?: string | null;
  textContent?: string | null;
  referencedDeliverableId?: string | null;
  submittedByName: string;
  submittedAtUtc: string;
  notes?: string | null;
}

export interface RequirementSubmissionDto {
  id: string;
  requirementId: string;
  artifactSelectionId?: string | null;
  currentVersionNumber: number;
  status: string;
  awardedMarks: number;
  submittedByName: string;
  submittedAtUtc: string;
  reviewedByName?: string | null;
  reviewedByRole?: string | null;
  reviewedAtUtc?: string | null;
  reviewerRemarks?: string | null;
  versions: RequirementSubmissionVersionDto[];
}

export interface AdjustmentRequestDto {
  id: string;
  projectTeamId: string;
  stageConfigId: string;
  requirementId: string;
  requirementTitle: string;
  requestType: "AlternativeSubmission" | "NaExemption";
  status: string;
  reason: string;
  justification: string;
  proposedAlternativeTitle?: string | null;
  proposedAlternativeDescription?: string | null;
  requiresAdminApproval: boolean;
  requestedByName: string;
  requestedAtUtc: string;
  guideRemarks?: string | null;
  adminRemarks?: string | null;
}

export interface RequirementStatusDto {
  requirement: EvaluationRequirementDto;
  submission?: RequirementSubmissionDto | null;
  activeAdjustment?: AdjustmentRequestDto | null;
  isRemovedForTeam?: boolean;
  isCustomizedForTeam?: boolean;
  originalMaxMarks?: number | null;
  overrideReason?: string | null;
}

export interface TeamArtifactSelectionDto {
  id: string;
  flexibleGroupId: string;
  artifactKey: string;
  artifactLabel: string;
  isCustom: boolean;
  justification?: string | null;
  approvalStatus: string;
  reviewerRemarks?: string | null;
  submission?: RequirementSubmissionDto | null;
}

export interface FlexibleGroupStatusDto {
  group: FlexibleRequirementGroupDto;
  selections: TeamArtifactSelectionDto[];
  approvedCount: number;
  earnedMarks: number;
  isCompleted: boolean;
}

export interface StageEvaluationRecordDto {
  id: string;
  rubricCriterionId?: string | null;
  studentUserId?: string | null;
  studentName?: string | null;
  evaluatorName: string;
  evaluatorRole: string;
  score: number;
  maxMarks: number;
  remarks?: string | null;
  marksStatus: string;
  evaluatedAtUtc: string;
}

export interface EvaluationScheduleEntryDto {
  id: string;
  stageConfigId: string;
  projectTeamId?: string | null;
  scheduledDateUtc: string;
  timeSlot: string;
  venueOrMeetingLink: string;
  instructions?: string | null;
  evaluationDeadlineUtc?: string | null;
  assignedEvaluatorIds: string[];
}

export interface TeamStageJourneyDto {
  stageConfigId: string;
  orderIndex: number;
  title: string;
  description?: string | null;
  instructions?: string | null;
  stageType: string;
  evaluatorType: "FacultyGuide" | "VivaPanel";
  isGraded: boolean;
  originalMaxMarks: number;
  applicableMaxMarks: number;
  earnedMarks: number;
  normalizedMarks: number;
  finalMarks: number;
  marksStatus: string;
  status: string;
  isUnlocked: boolean;
  lockReasons: string[];
  startDateUtc?: string | null;
  submissionDeadlineUtc?: string | null;
  evaluationDateUtc?: string | null;
  downstreamReviewFlagged: boolean;
  canCurrentUserScore: boolean;
  requirements: RequirementStatusDto[];
  flexibleGroups: FlexibleGroupStatusDto[];
  rubricCriteria: EvaluationStageRubricCriterionDto[];
  evaluationRecords: StageEvaluationRecordDto[];
  schedule?: EvaluationScheduleEntryDto | null;
}

export interface TeamEvaluationJourneyDto {
  teamId: string;
  teamCode: string;
  teamName?: string | null;
  projectTitle: string;
  academicTrackId: string;
  trackName: string;
  planVersionNumber: number;
  declaredMaxMarks: number;
  publishedMarksEarned: number;
  provisionalMarksEarned: number;
  resultsPublished: boolean;
  members?: { userId: string; fullName: string; isLead?: boolean }[];
  stages: TeamStageJourneyDto[];
}

export interface EvaluationAnalyticsOverviewDto {
  academicTrackId: string;
  trackName: string;
  totalParticipatingTeams: number;
  teamsAwaitingGuideApproval: number;
  pendingSubmissionsCount: number;
  pendingExemptionsCount: number;
  overdueRequirementsCount: number;
  completedEvaluationsCount: number;
  resultsPublished: boolean;
  stageSummaries: {
    stageConfigId: string;
    orderIndex: number;
    stageTitle: string;
    unlockedTeamsCount: number;
    completedTeamsCount: number;
  }[];
  matrix: {
    teamId: string;
    teamCode: string;
    teamName?: string | null;
    projectTitle: string;
    guideName?: string | null;
    totalEarnedMarks: number;
    declaredMaxMarks: number;
    stages: {
      stageConfigId: string;
      stageTitle: string;
      status: string;
      isUnlocked: boolean;
      finalMarks: number;
      maxMarks: number;
    }[];
  }[];
}

export interface EvaluationAuditLogDto {
  id: string;
  actionType: string;
  actingRole: string;
  actingUserId: string;
  actingUserName?: string | null;
  planVersionNumber?: number | null;
  projectTeamId?: string | null;
  previousValueJson?: string | null;
  newValueJson?: string | null;
  reason?: string | null;
  timestampUtc: string;
}

export const evaluationWorkflowApi = {
  getTrackPlan: async (trackId: string, template?: string, checkOnly = true): Promise<EvaluationPlanDetailDto> => {
    const params = new URLSearchParams();
    if (template) params.set("template", template);
    if (checkOnly && !template) params.set("checkOnly", "true");
    const query = params.toString() ? `?${params.toString()}` : "";
    return apiClient.get<EvaluationPlanDetailDto>(`/api/evaluation-workflow/tracks/${trackId}/plan${query}`);
  },

  applyTemplate: async (trackId: string, templateKey: "engineering-default" | "blank"): Promise<EvaluationPlanDetailDto> => {
    return apiClient.post<EvaluationPlanDetailDto>(
      `/api/evaluation-workflow/tracks/${trackId}/apply-template?templateKey=${encodeURIComponent(templateKey)}`
    );
  },

  saveDraftPlan: async (trackId: string, payload: SaveEvaluationPlanRequest): Promise<EvaluationPlanDetailDto> => {
    return apiClient.put<EvaluationPlanDetailDto>(`/api/evaluation-workflow/tracks/${trackId}/plan`, payload);
  },

  validatePlan: async (trackId: string, payload?: SaveEvaluationPlanRequest): Promise<PlanValidationResultDto> => {
    return apiClient.post<PlanValidationResultDto>(`/api/evaluation-workflow/tracks/${trackId}/validate`, payload ?? null);
  },

  publishPlan: async (trackId: string): Promise<EvaluationPlanDetailDto> => {
    return apiClient.post<EvaluationPlanDetailDto>(`/api/evaluation-workflow/tracks/${trackId}/publish`);
  },

  getAmendmentImpact: async (trackId: string): Promise<PlanAmendmentImpactDto> => {
    return apiClient.get<PlanAmendmentImpactDto>(`/api/evaluation-workflow/tracks/${trackId}/amendment-impact`);
  },

  createAmendment: async (trackId: string, changeSummary: string, confirmImpact: boolean): Promise<EvaluationPlanDetailDto> => {
    return apiClient.post<EvaluationPlanDetailDto>(`/api/evaluation-workflow/tracks/${trackId}/amendments`, {
      changeSummary,
      confirmImpact,
    });
  },

  getStudentJourney: async (): Promise<TeamEvaluationJourneyDto> => {
    return apiClient.get<TeamEvaluationJourneyDto>(`/api/evaluation-workflow/student/journey`);
  },

  getTeamJourney: async (teamId: string): Promise<TeamEvaluationJourneyDto> => {
    return apiClient.get<TeamEvaluationJourneyDto>(`/api/evaluation-workflow/teams/${teamId}/journey`);
  },

  selectFlexibleArtifacts: async (
    groupId: string,
    selections: { artifactKey: string; artifactLabel: string; isCustom: boolean; justification?: string }[]
  ): Promise<void> => {
    await apiClient.post(`/api/evaluation-workflow/groups/${groupId}/select-artifacts`, { selections });
  },

  reviewArtifactSelection: async (
    selectionId: string,
    decision: "Approve" | "RequestChanges" | "Reject",
    remarks?: string
  ): Promise<void> => {
    await apiClient.post(`/api/evaluation-workflow/artifact-selections/${selectionId}/review`, { decision, remarks });
  },

  submitRequirement: async (
    requirementId: string,
    formData: FormData
  ): Promise<RequirementSubmissionDto> => {
    return apiClient.postFormData<RequirementSubmissionDto>(
      `/api/evaluation-workflow/requirements/${requirementId}/submit`,
      formData
    );
  },

  reviewSubmission: async (
    submissionId: string,
    decision: "Approve" | "RequestChanges" | "Reject",
    remarks?: string,
    awardedMarks?: number
  ): Promise<{ message: string; awardedMarks: number }> => {
    return apiClient.post<{ message: string; awardedMarks: number }>(
      `/api/evaluation-workflow/submissions/${submissionId}/review`,
      { decision, remarks, awardedMarks }
    );
  },

  downloadVersionUrl: (versionId: string): string =>
    `/api/evaluation-workflow/submissions/versions/${versionId}/download`,

  openSubmissionVersion: async (versionId: string, fileName?: string | null): Promise<void> => {
    const blob = await apiClient.getBlob(
      `/api/evaluation-workflow/submissions/versions/${versionId}/download`
    );
    const url = URL.createObjectURL(blob);
    const popup = window.open(url, "_blank", "noopener,noreferrer");
    if (!popup) {
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName || "submission";
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },

  createAdjustmentRequest: async (payload: {
    stageConfigId: string;
    requirementId: string;
    requestType: "AlternativeSubmission" | "NaExemption";
    reason: string;
    justification: string;
    proposedAlternativeTitle?: string;
    proposedAlternativeDescription?: string;
  }): Promise<AdjustmentRequestDto> => {
    return apiClient.post<AdjustmentRequestDto>(`/api/evaluation-workflow/adjustments`, payload);
  },

  reviewAdjustmentRequest: async (
    adjustmentId: string,
    decision: "Approve" | "Recommend" | "RequestChanges" | "Reject",
    remarks?: string
  ): Promise<void> => {
    await apiClient.post(`/api/evaluation-workflow/adjustments/${adjustmentId}/review`, { decision, remarks });
  },

  evaluateStage: async (
    teamId: string,
    stageId: string,
    payload: {
      scores: { rubricCriterionId?: string | null; studentUserId?: string | null; score: number; remarks?: string }[];
      remarks?: string;
      finalize: boolean;
      publish: boolean;
    }
  ): Promise<void> => {
    await apiClient.post(`/api/evaluation-workflow/teams/${teamId}/stages/${stageId}/evaluate`, payload);
  },

  upsertSchedule: async (
    trackId: string,
    payload: {
      stageConfigId: string;
      projectTeamId?: string | null;
      scheduledDateUtc: string;
      timeSlot: string;
      venueOrMeetingLink: string;
      instructions?: string;
      evaluationDeadlineUtc?: string | null;
      assignedEvaluatorIds: string[];
    }
  ): Promise<EvaluationScheduleEntryDto> => {
    return apiClient.post<EvaluationScheduleEntryDto>(
      `/api/evaluation-workflow/tracks/${trackId}/schedules`,
      payload
    );
  },

  reopenStage: async (teamId: string, stageId: string, reason: string, flagDownstreamStages = true): Promise<void> => {
    await apiClient.post(`/api/evaluation-workflow/teams/${teamId}/stages/${stageId}/reopen`, {
      reason,
      flagDownstreamStages,
    });
  },

  customizeStageRequirements: async (
    teamId: string,
    stageId: string,
    payload: {
      overrides: { requirementId: string; isRemoved: boolean; customTitle?: string; customMaxMarks?: number }[];
      autoRedistribute: boolean;
      reason?: string;
    }
  ): Promise<void> => {
    await apiClient.put(`/api/evaluation-workflow/teams/${teamId}/stages/${stageId}/customize-requirements`, payload);
  },

  getTrackAnalytics: async (trackId: string): Promise<EvaluationAnalyticsOverviewDto> => {
    return apiClient.get<EvaluationAnalyticsOverviewDto>(`/api/evaluation-workflow/tracks/${trackId}/analytics`);
  },

  getTrackResults: async (trackId: string): Promise<import("./dynamicEvalApi").DynamicTrackResultsDto> => {
    return apiClient.get<import("./dynamicEvalApi").DynamicTrackResultsDto>(`/api/evaluation-workflow/tracks/${trackId}/results`);
  },

  publishTrackResults: async (trackId: string): Promise<{ success: boolean; message: string }> => {
    return apiClient.post<{ success: boolean; message: string }>(`/api/evaluation-workflow/tracks/${trackId}/publish-results`, {});
  },

  getAuditLogs: async (trackId: string): Promise<EvaluationAuditLogDto[]> => {
    return apiClient.get<EvaluationAuditLogDto[]>(`/api/evaluation-workflow/tracks/${trackId}/audit-logs`);
  },
};
