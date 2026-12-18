import { QueryClient } from "@tanstack/react-query";
import { collegeApi } from "./collegeApi";
import { coordinatorApi } from "./coordinatorApi";
import { dynamicEvalApi } from "./dynamicEvalApi";
import { facultyApi } from "./facultyApi";
import { hodApi } from "./hodApi";
import { studentApi } from "./studentApi";

export function prefetchWindowData(queryClient: QueryClient, trackId: string): void {
  if (!trackId) return;
  void queryClient.prefetchQuery({
    queryKey: ["track", "evaluation-plan", trackId],
    queryFn: () => dynamicEvalApi.getTrackPlan(trackId),
  });
  void queryClient.prefetchQuery({
    queryKey: ["shared", "project-ideas", trackId],
    queryFn: () => coordinatorApi.getProjectIdeas(trackId).then((res) => res || []),
  });
  void queryClient.prefetchQuery({
    queryKey: ["shared", "viva-panels", trackId],
    queryFn: async () => {
      const [panelsRes, teamsRes, facRes] = await Promise.all([
        coordinatorApi.getPanels().catch(() => []),
        coordinatorApi.getTeams(undefined, trackId).catch(() => []),
        coordinatorApi.getFaculty().catch(() => []),
      ]);
      return {
        panels: panelsRes || [],
        teams: teamsRes || [],
        faculty: facRes || [],
      };
    },
  });
}

export function prefetchRouteData(queryClient: QueryClient, href: string): void {
  const path = href.split("?")[0];

  // Student Workspace
  if (path === "/student") {
    void queryClient.prefetchQuery({
      queryKey: ["student", "dashboard"],
      queryFn: () => studentApi.getDashboard().catch(() => null),
    });
    void queryClient.prefetchQuery({
      queryKey: ["student", "workspace"],
      queryFn: () => studentApi.getWorkspace().catch(() => null),
    });
    return;
  }
  if (path === "/student/explore") {
    void queryClient.prefetchQuery({
      queryKey: ["student", "dashboard"],
      queryFn: () => studentApi.getDashboard().catch(() => null),
    });
    void queryClient.prefetchQuery({
      queryKey: ["student", "tracks"],
      queryFn: () => studentApi.getAvailableTracks().catch(() => []),
    });
    void queryClient.prefetchQuery({
      queryKey: ["student", "explore-teams", "", ""],
      queryFn: () => studentApi.explorePublishedTeams().catch(() => []),
    });
    return;
  }
  if (path === "/student/portfolio") {
    void queryClient.prefetchQuery({
      queryKey: ["student", "verified-portfolio"],
      queryFn: () => studentApi.getVerifiedPortfolio().catch(() => null),
    });
    return;
  }
  if (path === "/student/profile") {
    void queryClient.prefetchQuery({
      queryKey: ["student", "profile"],
      queryFn: () => studentApi.getProfile().catch(() => null),
    });
    return;
  }

  // Faculty Guide
  if (path === "/faculty") {
    void queryClient.prefetchQuery({
      queryKey: ["faculty", "dashboard-all"],
      queryFn: async () => {
        const [queueRes, teamsRes, defenseRes] = await Promise.allSettled([
          facultyApi.getActionQueue(),
          facultyApi.getMentoredTeams(),
          facultyApi.getAssignedDefenseTeams(),
        ]);
        return {
          actionQueue: queueRes.status === "fulfilled" ? queueRes.value : null,
          mentoredTeams: teamsRes.status === "fulfilled" ? teamsRes.value : [],
          defenseTeams: defenseRes.status === "fulfilled" ? defenseRes.value : [],
        };
      },
    });
    return;
  }
  if (path === "/faculty/proposals") {
    void queryClient.prefetchQuery({
      queryKey: ["faculty", "proposals"],
      queryFn: async () => {
        const [teamsRes, reqsRes] = await Promise.allSettled([
          facultyApi.getMentoredTeams(),
          facultyApi.getGuideRequests(),
        ]);
        return {
          proposals: teamsRes.status === "fulfilled" ? teamsRes.value : [],
          guideRequests: reqsRes.status === "fulfilled" ? reqsRes.value : [],
        };
      },
    });
    return;
  }
  if (path === "/faculty/teams") {
    void queryClient.prefetchQuery({
      queryKey: ["faculty", "mentored-teams"],
      queryFn: () => facultyApi.getMentoredTeams().catch(() => []),
    });
    return;
  }
  if (path === "/faculty/evaluations") {
    void queryClient.prefetchQuery({
      queryKey: ["faculty", "defense-teams"],
      queryFn: () => facultyApi.getAssignedDefenseTeams().catch(() => []),
    });
    return;
  }

  // Coordinator
  if (path === "/coordinator") {
    void queryClient.prefetchQuery({
      queryKey: ["coordinator", "workspace-all"],
      queryFn: async () => {
        const [tracksRes, teamsRes, ideasRes, facRes, panelsRes] = await Promise.all([
          coordinatorApi.getTracks().catch(() => []),
          coordinatorApi.getTeams().catch(() => []),
          coordinatorApi.getProjectIdeas().catch(() => []),
          coordinatorApi.getFaculty().catch(() => []),
          coordinatorApi.getPanels().catch(() => []),
        ]);
        return {
          assignedTracks: tracksRes || [],
          teams: teamsRes || [],
          projectIdeas: ideasRes || [],
          faculty: facRes || [],
          panels: panelsRes || [],
        };
      },
    });
    return;
  }

  // HOD
  if (path === "/hod" || path === "/hod/overview") {
    void queryClient.prefetchQuery({
      queryKey: ["hod", "overview"],
      queryFn: async () => {
        const [dashRes, tracksRes, projRes, facRes] = await Promise.allSettled([
          hodApi.getDashboard(),
          hodApi.getTracks(),
          hodApi.getProjects(),
          hodApi.getFaculty(),
        ]);
        return {
          dashboard: dashRes.status === "fulfilled" ? dashRes.value : null,
          tracks: tracksRes.status === "fulfilled" && tracksRes.value ? tracksRes.value : [],
          projects: projRes.status === "fulfilled" && projRes.value ? projRes.value : [],
          faculty: facRes.status === "fulfilled" && facRes.value ? facRes.value : [],
        };
      },
    });
    return;
  }
  if (path === "/hod/projects") {
    void queryClient.prefetchQuery({
      queryKey: ["hod", "projects-page"],
      queryFn: async () => {
        const [projRes, tracksRes, facRes] = await Promise.allSettled([
          hodApi.getProjects(),
          hodApi.getTracks(),
          hodApi.getFaculty(),
        ]);
        return {
          projects: projRes.status === "fulfilled" && projRes.value ? projRes.value : [],
          tracks: tracksRes.status === "fulfilled" && tracksRes.value ? tracksRes.value : [],
          faculty: facRes.status === "fulfilled" && facRes.value ? facRes.value : [],
        };
      },
    });
    return;
  }
  if (path === "/hod/approvals") {
    void queryClient.prefetchQuery({
      queryKey: ["hod", "approvals"],
      queryFn: async () => {
        const [propRes, excRes, unlRes] = await Promise.allSettled([
          hodApi.getProposals(),
          hodApi.getExceptions(),
          hodApi.getGradeUnlocks(),
        ]);
        return {
          proposals: propRes.status === "fulfilled" && propRes.value ? propRes.value : [],
          exceptions: excRes.status === "fulfilled" && excRes.value ? excRes.value : [],
          gradeUnlocks: unlRes.status === "fulfilled" && unlRes.value ? unlRes.value : [],
        };
      },
    });
    return;
  }
  if (path === "/hod/reports") {
    void queryClient
      .fetchQuery({
        queryKey: ["hod", "tracks"],
        queryFn: () => hodApi.getTracks(),
      })
      .then((tracks) => {
        const firstTrackId = tracks?.[0]?.id;
        if (!firstTrackId) return;
        void queryClient.prefetchQuery({
          queryKey: ["hod", "track-results", firstTrackId],
          queryFn: async () => {
            const [data, projectsList] = await Promise.all([
              dynamicEvalApi.getTrackResults(firstTrackId),
              hodApi.getProjects({ trackId: firstTrackId }).catch(() => []),
            ]);
            return { results: data, trackTeams: projectsList || [] };
          },
        });
      })
      .catch(() => null);
    return;
  }
  if (path === "/hod/students" || path === "/hod/faculty" || path === "/hod/people") {
    void queryClient.prefetchQuery({
      queryKey: ["hod", "students-and-context"],
      queryFn: async () => {
        const [studentsData, ctxData] = await Promise.all([
          hodApi.getStudents(),
          hodApi.getAcademicContext().catch(() => null),
        ]);
        return { students: studentsData, context: ctxData };
      },
    });
    void queryClient.prefetchQuery({
      queryKey: ["hod", "faculty"],
      queryFn: () => hodApi.getFaculty().then((d) => (Array.isArray(d) ? d : [])),
    });
    return;
  }

  // College Admin
  if (path === "/college") {
    void queryClient.prefetchQuery({
      queryKey: ["college", "overview"],
      queryFn: () => collegeApi.getOverview(),
    });
    void queryClient.prefetchQuery({
      queryKey: ["college", "announcements"],
      queryFn: () => collegeApi.getAnnouncements().then((items) => (Array.isArray(items) ? items : [])),
    });
    return;
  }
  if (path === "/college/courses" || path === "/college/departments" || path === "/college/branches") {
    void queryClient.prefetchQuery({
      queryKey: ["college", "courses-and-branches"],
      queryFn: async () => {
        const [progRes, deptRes] = await Promise.allSettled([
          collegeApi.getCoursePrograms(),
          collegeApi.getDepartments(),
        ]);
        return {
          programs: progRes.status === "fulfilled" && progRes.value?.length ? progRes.value : [],
          departments: deptRes.status === "fulfilled" && deptRes.value?.length ? deptRes.value : [],
          errorMsg: null,
        };
      },
    });
    return;
  }
  if (path === "/college/hods") {
    void queryClient.prefetchQuery({
      queryKey: ["college", "hod-management"],
      queryFn: async () => {
        const [hodRes, deptRes, staffRes] = await Promise.all([
          collegeApi.getHods(),
          collegeApi.getDepartments(),
          collegeApi.getStaffUsers({ role: "Faculty" }),
        ]);
        return {
          hods: hodRes || [],
          departments: deptRes || [],
          facultyList: staffRes || [],
        };
      },
    });
    return;
  }
  if (path === "/college/faculty") {
    void queryClient.prefetchQuery({
      queryKey: ["college", "staff-directory"],
      queryFn: async () => {
        const [userRes, deptRes] = await Promise.all([
          collegeApi.getStaffUsers(),
          collegeApi.getDepartments(),
        ]);
        return {
          users: (userRes || []).filter((u) => u.role !== "SuperAdmin"),
          departments: deptRes || [],
        };
      },
    });
    return;
  }
  if (path === "/college/students") {
    void queryClient.prefetchQuery({
      queryKey: ["college", "students-management"],
      queryFn: async () => {
        const [studentRes, deptRes, progRes, historyRes] = await Promise.all([
          collegeApi.getStudents(),
          collegeApi.getDepartments(),
          collegeApi.getCoursePrograms(),
          collegeApi.getRosterImportHistory().catch(() => []),
        ]);
        return {
          students: (studentRes || []).map((s) => ({
            ...s,
            status: s.isActive ? (s.isActivated ? "Active" : "Pending") : "Inactive",
          })),
          departments: deptRes || [],
          programs: progRes || [],
          importHistory: historyRes || [],
        };
      },
    });
    return;
  }
  if (path === "/college/announcements") {
    void queryClient.prefetchQuery({
      queryKey: ["college", "announcements"],
      queryFn: () => collegeApi.getAnnouncements().then((items) => (Array.isArray(items) ? items : [])),
    });
    return;
  }
  if (path === "/college/settings") {
    void queryClient.prefetchQuery({
      queryKey: ["college", "settings-bundle"],
      queryFn: async () => {
        const [settingsRes, sessionsRes, activeSessionRes] = await Promise.all([
          collegeApi.getSettings(),
          collegeApi.getAcademicSessions().catch(() => []),
          collegeApi.getActiveSession().catch(() => null),
        ]);
        return {
          settings: settingsRes,
          sessions: sessionsRes || [],
          activeSession: activeSessionRes,
        };
      },
    });
  }
}
