import { apiClient } from "./apiClient";

export type EvalPlanStatus = "Draft" | "Published";
export type EvalScope = "Team" | "Individual";
export type EvalMarkedBy = "Guide" | "HodOrCoordinator" | "Any";
export type EvalSubmissionType = "File" | "Url";
export type EvalSubmissionStatus = "Pending" | "Approved" | "RevisionRequested";
export type EvalScoreStatus = "Draft" | "Submitted" | "Locked";
export type EvalWindowStatus = "Upcoming" | "Open" | "Closed";

export interface EvalSubmissionSlotDto {
  id?: string;
  label: string;
  slotType: EvalSubmissionType;
  orderIndex: number;
}

export interface EvalItemDto {
  id?: string;
  title: string;
  orderIndex: number;
  maxMarks: number;
  scope: EvalScope;
}

export interface EvalStageDto {
  id?: string;
  title: string;
  orderIndex: number;
  maxMarks: number;
  markedBy: EvalMarkedBy;
  startDateUtc: string;
  dueDateUtc: string;
  instructions?: string | null;
  items: EvalItemDto[];
  submissionSlots: EvalSubmissionSlotDto[];
}

export interface EvalPlanDto {
  id: string;
  academicTrackId: string;
  title: string;
  totalMaxMarks: number;
  status: EvalPlanStatus;
  publishedAtUtc?: string | null;
  updatedAtUtc: string;
  stages: EvalStageDto[];
}

export interface SaveEvalPlanPayload {
  title: string;
  totalMaxMarks: number;
  stages: Omit<EvalStageDto, "maxMarks">[];
}

export interface MarkingTeamSummaryDto {
  teamId: string;
  teamCode: string;
  teamName: string;
  projectTitle: string;
  guideName?: string | null;
  memberCount: number;
  earnedMarks: number;
  totalMaxMarks: number;
  lockedStagesCount: number;
  totalStagesCount: number;
  pendingSubmissionsCount: number;
}

export interface TeamMemberBriefDto {
  userId: string;
  fullName: string;
  enrollmentCode?: string | null;
  isLead: boolean;
}

export interface EvalSubmissionDto {
  id: string;
  stageId: string;
  submissionSlotId?: string | null;
  fileName?: string | null;
  fileSizeBytes?: number | null;
  externalUrl?: string | null;
  studentNote?: string | null;
  status: EvalSubmissionStatus;
  reviewFeedback?: string | null;
  reviewedByName?: string | null;
  reviewedAtUtc?: string | null;
  submittedByName?: string | null;
  submittedAtUtc: string;
}

export interface EvalScoreEntryDto {
  itemId: string;
  studentId?: string | null;
  marks?: number | null;
  isAbsent: boolean;
  remarks?: string | null;
  status: EvalScoreStatus;
  updatedByName?: string | null;
  updatedAtUtc?: string | null;
}

export interface MarkingStageViewDto {
  stage: EvalStageDto & { id: string };
  submissions: EvalSubmissionDto[];
  scores: EvalScoreEntryDto[];
  stageStatus: EvalScoreStatus;
  canCurrentUserMark: boolean;
  canCurrentUserLock: boolean;
  canCurrentUserUnlock: boolean;
  canCurrentUserReviewSubmission: boolean;
  lastUpdatedByName?: string | null;
  lastUpdatedAtUtc?: string | null;
  stageRemarks?: string | null;
  teamEarnedMarks: number;
  areMarksVisibleToStudent: boolean;
  windowStatus: EvalWindowStatus;
}

export interface TeamMarkingWorkspaceDto {
  teamId: string;
  teamCode: string;
  teamName: string;
  projectTitle: string;
  guideName?: string | null;
  trackId: string;
  trackName: string;
  plan?: EvalPlanDto | null;
  members: TeamMemberBriefDto[];
  stages: MarkingStageViewDto[];
  isStudentView: boolean;
  totalEarnedMarks: number;
  totalMaxMarks: number;
}

export interface SaveStageScoresPayload {
  submit: boolean;
  remarks?: string;
  entries: {
    itemId: string;
    studentId?: string | null;
    marks?: number | null;
    isAbsent: boolean;
  }[];
}

export interface StudentResultRowDto {
  studentId: string;
  studentName: string;
  enrollmentCode?: string | null;
  teamId: string;
  teamCode: string;
  projectTitle: string;
  guideName?: string | null;
  stageMarks: Record<string, number | null>;
  stageStatuses?: Record<string, string>;
  totalEarned: number;
  totalMax: number;
  allStagesLocked: boolean;
}

export interface TrackResultsDto {
  trackId: string;
  trackName: string;
  hasPublishedPlan: boolean;
  totalMaxMarks: number;
  stages: (EvalStageDto & { id: string })[];
  rows: StudentResultRowDto[];
}

export const evalApi = {
  getPlanByTrack: (trackId: string) =>
    apiClient.get<{ plan: EvalPlanDto | null }>(`/api/eval/plans/track/${trackId}`),

  savePlan: (trackId: string, payload: SaveEvalPlanPayload) =>
    apiClient.put<{ plan: EvalPlanDto }>(`/api/eval/plans/track/${trackId}`, payload),

  applyTemplate: (trackId: string, templateKey: "minor-100" | "major-100") =>
    apiClient.post<{ plan: EvalPlanDto }>(`/api/eval/plans/track/${trackId}/apply-template`, {
      templateKey,
    }),

  publishPlan: (trackId: string) =>
    apiClient.post<{ plan: EvalPlanDto }>(`/api/eval/plans/track/${trackId}/publish`, {}),

  getTrackMarkingTeams: (trackId: string) =>
    apiClient.get<{ teams: MarkingTeamSummaryDto[]; hasPublishedPlan: boolean }>(
      `/api/eval/marking/track/${trackId}/teams`
    ),

  getTeamMarkingWorkspace: (teamId: string) =>
    apiClient.get<TeamMarkingWorkspaceDto>(`/api/eval/marking/team/${teamId}`),

  saveStageScores: (teamId: string, stageId: string, payload: SaveStageScoresPayload) =>
    apiClient.put<{ saved: boolean; status: EvalScoreStatus }>(
      `/api/eval/marking/team/${teamId}/stage/${stageId}`,
      payload
    ),

  lockStageScores: (teamId: string, stageId: string) =>
    apiClient.post<{ locked: boolean }>(
      `/api/eval/marking/team/${teamId}/stage/${stageId}/lock`,
      {}
    ),

  unlockStageScores: (teamId: string, stageId: string, reason: string) =>
    apiClient.post<{ unlocked: boolean }>(
      `/api/eval/marking/team/${teamId}/stage/${stageId}/unlock`,
      { reason }
    ),

  submitForStage: async (stageId: string, formData: FormData) => {
    const res = await fetch(`/api/proxy/api/eval/submissions/stage/${stageId}`, {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      let msg = "Submission failed.";
      try {
        const err = (await res.json()) as { message?: string };
        if (err?.message) msg = err.message;
      } catch {
        // ignore parse failure
      }
      throw new Error(msg);
    }
    return (await res.json()) as { submission: EvalSubmissionDto };
  },

  reviewSubmission: (
    submissionId: string,
    decision: "Approved" | "RevisionRequested",
    feedback: string
  ) =>
    apiClient.post<{ submission: EvalSubmissionDto }>(
      `/api/eval/submissions/${submissionId}/review`,
      { decision, feedback }
    ),

  getSubmissionDownloadUrl: (submissionId: string) =>
    `/api/proxy/api/eval/submissions/${submissionId}/download`,

  getRecordPdfUrl: (teamId: string) =>
    `/api/proxy/api/eval/marking/team/${teamId}/record-pdf`,

  getTrackResults: (trackId: string) =>
    apiClient.get<TrackResultsDto>(`/api/eval/results/track/${trackId}`),
};
