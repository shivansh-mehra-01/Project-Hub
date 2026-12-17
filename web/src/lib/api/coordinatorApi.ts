import { apiClient } from "./apiClient";
import {
  AssignGuideRequest,
  BulkIdeaPreviewResponse,
  BulkImportProjectIdeasRequest,
  CreateExceptionRequest,
  ProjectIdeaItemDto,
  ProjectProposalDto,
  ReviewProjectIdeaRequest,
  ScheduleVivaPanelRequest,
  SubmitProjectIdeaRequest,
  VivaPanelDto,
} from "./types";

export const coordinatorApi = {
  getTracks: () =>
    apiClient.get<import("./types").CollegeTrackDto[]>("/api/coordinator/tracks"),

  getTeams: (departmentId?: string, trackId?: string) =>
    apiClient.get<ProjectProposalDto[]>("/api/coordinator/teams", {
      params: { departmentId, trackId },
    }),

  getFaculty: () =>
    apiClient.get<Array<{ id: string; fullName: string; designation?: string; isAvailable: boolean; currentMentoredTeams: number; maxMentorTeams: number }>>(
      "/api/coordinator/faculty"
    ),

  verifyProposal: (teamId: string, remarks?: string) =>
    apiClient.post<{ success: boolean; teamId: string; status: string }>(
      `/api/coordinator/proposals/${teamId}/verify`,
      remarks ? { remarks } : {}
    ),

  returnProposal: (teamId: string, remarks: string) =>
    apiClient.post<{ success: boolean; teamId: string; status: string }>(
      `/api/coordinator/proposals/${teamId}/return`,
      { remarks }
    ),

  assignGuide: (teamId: string, data: AssignGuideRequest) =>
    apiClient.post<{ success: boolean; teamId: string; guideId: string; guideName: string }>(
      `/api/coordinator/teams/${teamId}/assign-guide`,
      data
    ),

  getPanels: () => apiClient.get<VivaPanelDto[]>("/api/coordinator/panels"),

  schedulePanel: (data: ScheduleVivaPanelRequest) =>
    apiClient.post<VivaPanelDto>("/api/coordinator/panels", data),

  createException: (data: CreateExceptionRequest) =>
    apiClient.post<{ success: boolean; exceptionId?: string; status?: string }>("/api/coordinator/exceptions", data),

  exportMarksheetCsvBlob: (trackId?: string) =>
    apiClient.getBlob("/api/coordinator/export-marksheet", {
      params: trackId ? { trackId } : undefined,
    }),

  getProjectIdeas: (trackId?: string) =>
    apiClient.get<ProjectIdeaItemDto[]>("/api/coordinator/project-ideas", {
      params: trackId ? { trackId } : undefined,
    }),

  addExistingProjectIdea: (data: SubmitProjectIdeaRequest) =>
    apiClient.post<ProjectIdeaItemDto>("/api/coordinator/project-ideas", data),

  downloadProjectIdeasTemplateBlob: () =>
    apiClient.getBlob("/api/coordinator/project-ideas/template"),

  previewBulkProjectIdeas: (file: File, trackId?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    const qs = trackId ? `?trackId=${encodeURIComponent(trackId)}` : "";
    return apiClient.postFormData<BulkIdeaPreviewResponse>(
      `/api/coordinator/project-ideas/bulk-preview${qs}`,
      formData
    );
  },

  bulkImportProjectIdeas: (data: BulkImportProjectIdeasRequest) =>
    apiClient.post<ProjectIdeaItemDto[]>("/api/coordinator/project-ideas/bulk", data),

  reviewProjectIdea: (ideaId: string, data: ReviewProjectIdeaRequest) =>
    apiClient.post<{ success: boolean; ideaId: string; status: string }>(
      `/api/coordinator/project-ideas/${ideaId}/review`,
      data
    ),

  approveTeam: (teamId: string) =>
    apiClient.post<{ success: boolean; teamId: string; status: string; message: string }>(
      `/api/coordinator/teams/${teamId}/approve`,
      {}
    ),

  returnTeam: (teamId: string, remarks: string) =>
    apiClient.post<{ success: boolean; teamId: string; status: string; remarks: string }>(
      `/api/coordinator/teams/${teamId}/return`,
      { remarks }
    ),
};
