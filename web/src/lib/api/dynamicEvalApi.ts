import { apiClient } from "./apiClient";

export type PhaseEvaluatorType = "FacultyGuide" | "VivaPanel";
export type CriterionScoringType = "Team" | "Individual";
export type PhaseSubmissionStatus = "Pending" | "Submitted" | "Approved" | "RevisionRequested";

export interface EvaluationCriterionDto {
  id?: string;
  orderIndex: number;
  title: string;
  maxMarks: number;
  scoringType: CriterionScoringType;
}

export type DeliverableKind = "File" | "Link";

export interface StageDeliverableItemDto {
  id: string;
  title: string;
  kind: DeliverableKind;
  allowedFormats: string;
  isRequired: boolean;
}

export interface EvaluationPhaseDto {
  id?: string;
  orderIndex: number;
  name: string;
  evaluatorType: PhaseEvaluatorType;
  isGraded?: boolean;
  requiresDeliverable: boolean;
  deliverableLabel?: string | null;
  allowedFileTypes: string;
  deliverables?: StageDeliverableItemDto[];
  startDateUtc?: string | null;
  dueDateUtc?: string | null;
  maxMarks: number;
  criteria: EvaluationCriterionDto[];
}

export interface TrackEvaluationPlanDto {
  academicTrackId: string;
  trackName: string;
  totalMarks: number;
  resultsPublished: boolean;
  resultsPublishedAtUtc?: string | null;
  phases: EvaluationPhaseDto[];
}

export interface SubmittedLinkItemDto {
  id: string;
  title: string;
  url: string;
}

export interface TeamPhaseSubmissionDto {
  id: string;
  phaseId: string;
  fileName: string;
  fileSizeBytes: number;
  links?: SubmittedLinkItemDto[];
  status: PhaseSubmissionStatus;
  reviewerRemarks?: string | null;
  submittedByName: string;
  submittedAtUtc: string;
  reviewedByName?: string | null;
  reviewedAtUtc?: string | null;
}

export interface TeamPhaseScoreDto {
  criterionId: string;
  studentUserId?: string | null;
  studentName?: string | null;
  score: number;
  remarks?: string | null;
  evaluatorName: string;
  isLocked: boolean;
  submittedAtUtc: string;
}

export interface TeamPhaseStatusDto {
  phaseId: string;
  orderIndex: number;
  name: string;
  evaluatorType: PhaseEvaluatorType;
  isGraded?: boolean;
  requiresDeliverable: boolean;
  deliverableLabel?: string | null;
  allowedFileTypes: string;
  deliverables?: StageDeliverableItemDto[];
  startDateUtc?: string | null;
  dueDateUtc?: string | null;
  maxMarks: number;
  criteria: EvaluationCriterionDto[];
  submission?: TeamPhaseSubmissionDto | null;
  scores: TeamPhaseScoreDto[];
  isPhaseLocked: boolean;
  canCurrentUserScore: boolean;
  totalAwarded: number;
}

export interface BatchTeamProgressDto {
  teamId: string;
  teamCode: string;
  title: string;
  status: string;
  guideName?: string | null;
  memberCount: number;
  verifiedLogsCount: number;
  approvedSubmissionsCount: number;
  requiredSubmissionsCount: number;
  completedEvaluationsCount: number;
  totalPhasesCount: number;
}

export interface StudentPhaseResultRowDto {
  teamId: string;
  teamCode: string;
  projectTitle: string;
  studentUserId: string;
  studentName: string;
  enrollmentCode: string;
  phaseScores: Record<string, number>;
  totalScore: number;
  maxTotalScore: number;
  grade: string;
  isPassed: boolean;
  isEvaluationComplete?: boolean;
}

export interface DynamicTrackResultsDto {
  academicTrackId: string;
  trackName: string;
  resultsPublished: boolean;
  resultsPublishedAtUtc?: string | null;
  pendingTeamsCount?: number;
  phases: EvaluationPhaseDto[];
  rows: StudentPhaseResultRowDto[];
}

export const dynamicEvalApi = {
  getTrackPlan: (trackId: string) =>
    apiClient.get<TrackEvaluationPlanDto>(`/api/dynamic-eval/tracks/${trackId}/plan`),

  saveTrackPlan: (trackId: string, phases: EvaluationPhaseDto[]) =>
    apiClient.put<TrackEvaluationPlanDto>(`/api/dynamic-eval/tracks/${trackId}/plan`, { phases }),

  getStudentPhases: () =>
    apiClient.get<TeamPhaseStatusDto[]>("/api/dynamic-eval/student/phases"),

  submitPhaseDeliverable: (phaseId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiClient.post<TeamPhaseSubmissionDto>(
      `/api/dynamic-eval/student/phases/${phaseId}/submit`,
      formData
    );
  },

  submitPhaseLinks: (phaseId: string, links: SubmittedLinkItemDto[]) =>
    apiClient.post<TeamPhaseSubmissionDto>(
      `/api/dynamic-eval/student/phases/${phaseId}/submit-links`,
      { links }
    ),

  getTeamPhases: (teamId: string) =>
    apiClient.get<TeamPhaseStatusDto[]>(`/api/dynamic-eval/teams/${teamId}/phases`),

  reviewSubmission: (submissionId: string, approve: boolean, remarks?: string) =>
    apiClient.post<{ message: string; status: string }>(
      `/api/dynamic-eval/submissions/${submissionId}/review`,
      { approve, remarks }
    ),

  unlockSubmission: (submissionId: string, remarks?: string) =>
    apiClient.post<{ message: string; status: string }>(
      `/api/dynamic-eval/submissions/${submissionId}/unlock`,
      { remarks }
    ),

  submitPhaseScores: (
    teamId: string,
    phaseId: string,
    payload: {
      scores: { criterionId: string; studentUserId?: string | null; score: number }[];
      remarks?: string;
      lockScores: boolean;
    }
  ) =>
    apiClient.post<{ message: string }>(
      `/api/dynamic-eval/teams/${teamId}/phases/${phaseId}/score`,
      payload
    ),

  downloadSubmissionUrl: (submissionId: string) =>
    `/api/proxy/api/dynamic-eval/submissions/${submissionId}/download`,

  getBatchProgress: (trackId: string) =>
    apiClient.get<BatchTeamProgressDto[]>(`/api/dynamic-eval/tracks/${trackId}/batch-progress`),

  getTrackResults: (trackId: string) =>
    apiClient.get<DynamicTrackResultsDto>(`/api/dynamic-eval/tracks/${trackId}/results`),

  publishTrackResults: (trackId: string) =>
    apiClient.post<{ message: string; resultsPublishedAtUtc: string }>(
      `/api/dynamic-eval/tracks/${trackId}/publish-results`,
      {}
    ),
};
