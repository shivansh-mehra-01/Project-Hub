"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Search,
  Eye,
  CheckCircle2,
  ArrowUpDown,
  RotateCcw,
  ArrowLeft,
} from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { Badge } from "@/design-system/components/Badge";
import { Card, CardContent } from "@/design-system/components/Card";
import { Button } from "@/design-system/components/Button";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import {
  hodApi,
  HodProjectDto,
  CollegeTrackDto,
  FacultyWorkloadDto,
} from "@/lib/api";
import { EvaluationPlanEditor } from "@/features/shared/EvaluationPlanEditor";
import { ProjectBankManager } from "@/features/shared/ProjectBankManager";
import { HodTablePagination } from "../components/HodTablePagination";
import { HodProjectWindowsGrid } from "../components/HodProjectWindowsGrid";
import {
  HodWindowWorkspaceHeader,
  WindowInnerTab,
} from "../components/HodWindowWorkspaceHeader";
import { HodStartProjectWindowView } from "./HodStartProjectWindowView";
import { HodEditWindowModal } from "../components/HodEditWindowModal";
import { ProjectDetailsDrawer } from "../components/ProjectDetailsDrawer";
import { AssignGuideModal } from "../components/AssignGuideModal";

type SortField = "teamCode" | "title" | "guideName" | "status";
type SortDirection = "asc" | "desc";

export const HodProjectsView: React.FC = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [trackFilter, setTrackFilter] = useState("ALL");
  const [onlyWithoutGuide, setOnlyWithoutGuide] = useState(false);
  const [onlyAtRisk, setOnlyAtRisk] = useState(false);

  // Sorting and pagination states
  const [sortField, setSortField] = useState<SortField>("teamCode");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Window-first navigation states
  const [selectedWindowId, setSelectedWindowId] = useState<string | null>(null);
  const [showAllTeams, setShowAllTeams] = useState(false);
  const [showStartWindow, setShowStartWindow] = useState(false);
  const [windowInnerTab, setWindowInnerTab] = useState<WindowInnerTab>("teams");
  const [lifecycleBusy, setLifecycleBusy] = useState(false);

  // Modals & Drawers
  const [inspectingProject, setInspectingProject] = useState<HodProjectDto | null>(null);
  const [assigningProject, setAssigningProject] = useState<HodProjectDto | null>(null);
  const [editingWindowOpen, setEditingWindowOpen] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    const newParam = searchParams.get("new");
    const trackParam = searchParams.get("trackId");
    const statusParam = searchParams.get("status");
    const riskParam = searchParams.get("onlyAtRisk");
    const guideParam = searchParams.get("onlyWithoutGuide");
    const searchParam = searchParams.get("search");

    if (newParam === "1") {
      setShowStartWindow(true);
      setSelectedWindowId(null);
      setShowAllTeams(false);
    } else if (trackParam) {
      setShowStartWindow(false);
      setSelectedWindowId(trackParam);
      setTrackFilter(trackParam);
      setShowAllTeams(false);
    } else if (statusParam || riskParam === "true" || guideParam === "true" || searchParam) {
      setShowStartWindow(false);
      setShowAllTeams(true);
    } else {
      setShowStartWindow(false);
      setSelectedWindowId(null);
      setShowAllTeams(false);
    }

    if (statusParam) setStatusFilter(statusParam);
    if (riskParam === "true") setOnlyAtRisk(true);
    if (guideParam === "true") setOnlyWithoutGuide(true);
    if (searchParam) {
      setSearchQuery(searchParam);
      setDebouncedSearch(searchParam);
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const projectsPageQuery = useQuery({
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

  const projects = projectsPageQuery.data?.projects ?? [];
  const tracks = projectsPageQuery.data?.tracks ?? [];
  const faculty = projectsPageQuery.data?.faculty ?? [];
  const loading = projectsPageQuery.isLoading;

  const loadData = () => {
    void queryClient.invalidateQueries({ queryKey: ["hod", "projects-page"] });
  };

  // Reset pagination when any filter changes
  const handleFilterChange = (setter: (val: any) => void, value: any) => {
    setter(value);
    setCurrentPage(1);
  };

  // Clear all active filters
  const handleClearFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setStatusFilter("ALL");
    setTrackFilter("ALL");
    setOnlyWithoutGuide(false);
    setOnlyAtRisk(false);
    setCurrentPage(1);
  };

  const isAnyFilterActive = useMemo(() => {
    return (
      debouncedSearch !== "" ||
      statusFilter !== "ALL" ||
      trackFilter !== "ALL" ||
      onlyWithoutGuide ||
      onlyAtRisk
    );
  }, [debouncedSearch, statusFilter, trackFilter, onlyWithoutGuide, onlyAtRisk]);

  // Handle column sorting toggle
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
    setCurrentPage(1);
  };

  const selectedWindow = useMemo(
    () => (selectedWindowId ? tracks.find((t) => t.id === selectedWindowId) ?? null : null),
    [tracks, selectedWindowId]
  );

  useDashboardHeader({
    title: "Projects",
    breadcrumb: showStartWindow
      ? "Project Windows / Start New Project Window"
      : selectedWindow
      ? `Project Windows / ${selectedWindow.name}`
      : "Department Project Windows",
  });

  const windowProjects = useMemo(
    () => (selectedWindowId ? projects.filter((p) => p.academicTrackId === selectedWindowId) : projects),
    [projects, selectedWindowId]
  );

  const handleOpenWindow = (trackId: string) => {
    setSelectedWindowId(trackId);
    setTrackFilter(trackId);
    setShowAllTeams(false);
    setWindowInnerTab("teams");
    setCurrentPage(1);
    router.replace(`/hod/projects?trackId=${trackId}`, { scroll: false });
  };

  const handleOpenStartWindow = () => {
    setShowStartWindow(true);
    setSelectedWindowId(null);
    setShowAllTeams(false);
    router.replace("/hod/projects?new=1", { scroll: false });
  };

  const handleBackToWindows = () => {
    setSelectedWindowId(null);
    setShowAllTeams(false);
    setShowStartWindow(false);
    handleClearFilters();
    router.replace("/hod/projects", { scroll: false });
  };

  const handleLifecycleAction = async (
    trackId: string,
    action: "launch" | "pause" | "resume" | "close"
  ) => {
    setLifecycleBusy(true);
    try {
      if (action === "launch") await hodApi.launchTrack(trackId);
      if (action === "pause") await hodApi.pauseTrack(trackId);
      if (action === "resume") await hodApi.resumeTrack(trackId);
      if (action === "close") await hodApi.closeTrack(trackId);
      showToast(`Project window ${action}ed successfully.`);
      await loadData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : `Failed to ${action} project window.`);
    } finally {
      setLifecycleBusy(false);
    }
  };

  // Filtered dataset
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (selectedWindowId && p.academicTrackId !== selectedWindowId) return false;
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!selectedWindowId && trackFilter !== "ALL" && p.academicTrackId !== trackFilter) return false;
      if (onlyWithoutGuide && p.guideUserId) return false;
      if (onlyAtRisk && p.status !== "AtRisk" && p.missedLogStreak < 2) return false;

      if (debouncedSearch) {
        const q = debouncedSearch.toLowerCase();
        return (
          p.teamCode.toLowerCase().includes(q) ||
          (p.teamName && p.teamName.toLowerCase().includes(q)) ||
          p.title.toLowerCase().includes(q) ||
          p.domainTag.toLowerCase().includes(q) ||
          (p.guideName && p.guideName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [projects, selectedWindowId, statusFilter, trackFilter, onlyWithoutGuide, onlyAtRisk, debouncedSearch]);

  const activeQuickFilter = useMemo(() => {
    if (onlyWithoutGuide) return "NEEDS_GUIDE";
    if (onlyAtRisk) return "AT_RISK";
    if (statusFilter === "ActiveBuild") return "ACTIVE";
    if (statusFilter === "Completed") return "COMPLETED";
    if (statusFilter === "ALL") return "ALL";
    return "CUSTOM";
  }, [onlyWithoutGuide, onlyAtRisk, statusFilter]);

  const applyQuickFilter = (preset: "ALL" | "ACTIVE" | "NEEDS_GUIDE" | "AT_RISK" | "COMPLETED") => {
    setCurrentPage(1);
    setOnlyWithoutGuide(preset === "NEEDS_GUIDE");
    setOnlyAtRisk(preset === "AT_RISK");
    if (preset === "ACTIVE") setStatusFilter("ActiveBuild");
    else if (preset === "COMPLETED") setStatusFilter("Completed");
    else setStatusFilter("ALL");
  };

  const formatStatusLabel = (status: string) => {
    switch (status) {
      case "ActiveBuild":
        return "Active Build";
      case "PendingGuide":
        return "Pending Guide";
      case "PendingCoordinator":
        return "Pending Coord.";
      case "PendingHOD":
        return "Pending HOD";
      case "ReadyForViva":
        return "Ready for Viva";
      case "AtRisk":
        return "At Risk";
      default:
        return status;
    }
  };

  // Sorted dataset
  const sortedProjects = useMemo(() => {
    const list = [...filteredProjects];
    list.sort((a, b) => {
      let valA: string = "";
      let valB: string = "";

      if (sortField === "teamCode") {
        valA = a.teamName || a.teamCode || "";
        valB = b.teamName || b.teamCode || "";
      } else if (sortField === "title") {
        valA = a.title || "";
        valB = b.title || "";
      } else if (sortField === "guideName") {
        valA = a.guideName || "";
        valB = b.guideName || "";
      } else if (sortField === "status") {
        valA = a.status || "";
        valB = b.status || "";
      }

      const cmp = valA.localeCompare(valB, undefined, { numeric: true });
      return sortDirection === "asc" ? cmp : -cmp;
    });
    return list;
  }, [filteredProjects, sortField, sortDirection]);

  // Paginated slice
  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedProjects.slice(start, start + pageSize);
  }, [sortedProjects, currentPage, pageSize]);

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl border border-white/10 animate-in fade-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Mode 0: Start New Project Window (Inline Form) */}
      {showStartWindow ? (
        <HodStartProjectWindowView
          onBack={handleBackToWindows}
          onSuccess={() => {
            handleBackToWindows();
            showToast("Project window started successfully.");
            loadData();
          }}
        />
      ) : !selectedWindow && !showAllTeams ? (
        /* Mode 1: Window-First Directory (Default) */
        <HodProjectWindowsGrid
          tracks={tracks}
          projects={projects}
          loading={loading}
          onSelectWindow={handleOpenWindow}
          onStartNewWindow={handleOpenStartWindow}
        />
      ) : (
        <>
          {/* Mode 2: Inside a Particular Project Window */}
          {selectedWindow ? (
            <HodWindowWorkspaceHeader
              track={selectedWindow}
              trackProjects={windowProjects}
              activeTab={windowInnerTab}
              onTabChange={setWindowInnerTab}
              onBack={handleBackToWindows}
              onLifecycleAction={handleLifecycleAction}
              lifecycleBusy={lifecycleBusy}
            />
          ) : (
            /* Mode 3: Global All-Teams View */
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleBackToWindows}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Project Windows
              </button>
              <span className="text-xs text-slate-500">
                Showing all teams across {tracks.length} project window{tracks.length === 1 ? "" : "s"}
              </span>
            </div>
          )}

          {/* Inner Tab: Evaluation Plan */}
          {selectedWindow && windowInnerTab === "evaluation" ? (
            <EvaluationPlanEditor
              trackId={selectedWindow.id}
              trackName={selectedWindow.name}
              mode="plan"
              onSaved={() => {
                showToast("Evaluation plan saved.");
                loadData();
              }}
            />
          ) : selectedWindow && windowInnerTab === "marking" ? (
            <EvaluationPlanEditor
              trackId={selectedWindow.id}
              trackName={selectedWindow.name}
              mode="marking"
              onGoToPlan={() => setWindowInnerTab("evaluation")}
            />
          ) : selectedWindow && windowInnerTab === "ideas" ? (
            <ProjectBankManager trackId={selectedWindow.id} defaultAuthorLabel="HOD" />
          ) : selectedWindow && windowInnerTab === "rules" ? (
            /* Inner Tab: Rules & Deadlines */
            <Card className="border-slate-200/80 bg-white">
              <CardContent className="p-5 space-y-5 text-xs">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Window Rules &amp; Schedule</h3>
                    <p className="text-xs text-slate-500">
                      Team formation constraints, coordinator assignment, and registration deadlines.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setEditingWindowOpen(true)}
                  >
                    Edit Rules &amp; Deadlines
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Participation &amp; Team Rules
                    </h4>
                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
                      <div>
                        <span className="text-slate-500 block">Coordinator</span>
                        <span className="font-semibold text-slate-900">
                          {selectedWindow.coordinatorName || "Not Assigned"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Participation Mode</span>
                        <span className="font-semibold text-slate-900">
                          {selectedWindow.participationMode || "Team"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Team Size</span>
                        <span className="font-semibold text-slate-900">
                          {selectedWindow.minTeamSize === selectedWindow.maxTeamSize
                            ? `Exactly ${selectedWindow.minTeamSize} members`
                            : `${selectedWindow.minTeamSize} – ${selectedWindow.maxTeamSize} members`}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Team Eligibility</span>
                        <span className="font-semibold text-slate-900">
                          {selectedWindow.allowCrossBranchTeams ? "Cross-Branch Allowed" : "Same Branch Only"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Deadlines &amp; Evaluation
                    </h4>
                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-100">
                      <div>
                        <span className="text-slate-500 block">Registration Opens</span>
                        <span className="font-semibold text-slate-900">
                          {selectedWindow.registrationOpensUtc
                            ? new Date(selectedWindow.registrationOpensUtc).toLocaleDateString("en-IN")
                            : "Not set"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Proposal Deadline</span>
                        <span className="font-semibold text-slate-900">
                          {selectedWindow.proposalDeadlineUtc
                            ? new Date(selectedWindow.proposalDeadlineUtc).toLocaleDateString("en-IN")
                            : "Not set"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Final Submission</span>
                        <span className="font-semibold text-slate-900">
                          {selectedWindow.finalSubmissionDeadlineUtc
                            ? new Date(selectedWindow.finalSubmissionDeadlineUtc).toLocaleDateString("en-IN")
                            : "Managed per Stage"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Evaluation Plan</span>
                        <button
                          type="button"
                          onClick={() => setWindowInnerTab("evaluation")}
                          className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Stages &amp; Evaluation →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            /* Inner Tab: Teams & Projects Table (Default inside window OR global All Teams) */
            <Card className="border-slate-200/80 bg-white overflow-hidden shadow-2xs">
              {/* Minimal Integrated Search & Filter Bar */}
              <div className="p-3.5 sm:px-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search team, project, or guide..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="h-8.5 w-full pl-8 pr-3 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>

                  {!selectedWindowId && tracks.length > 0 && (
                    <select
                      value={trackFilter}
                      onChange={(e) => handleFilterChange(setTrackFilter, e.target.value)}
                      className="h-8.5 text-xs rounded-lg border border-slate-200 bg-white px-2.5 text-slate-800 focus:outline-none focus:border-brand-primary cursor-pointer"
                    >
                      <option value="ALL">All Academic Tracks</option>
                      {tracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "ALL", label: "All" },
                      { id: "ACTIVE", label: "Active" },
                      { id: "NEEDS_GUIDE", label: "Needs Guide" },
                      { id: "AT_RISK", label: "At Risk" },
                      { id: "COMPLETED", label: "Completed" },
                    ] as const
                  ).map((pill) => {
                    const active = activeQuickFilter === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => applyQuickFilter(pill.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? "bg-emerald-700 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}

                  {isAnyFilterActive && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer ml-1.5"
                      title="Reset filters"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-slate-50/75 border-b border-slate-200 text-slate-600 select-none">
              <tr>
                <th
                  onClick={() => handleSort("teamCode")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Team</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("title")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Project</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("guideName")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Guide</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("status")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Status</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-4 text-right font-semibold text-[11px] uppercase tracking-[0.06em] whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-900">
              {paginatedProjects.map((p) => {
                const statusVariant =
                  p.status === "Completed"
                    ? "success"
                    : p.status === "ActiveBuild"
                    ? "info"
                    : p.status === "AtRisk"
                    ? "danger"
                    : "neutral";

                const primaryTeamLabel = p.teamName?.trim() || p.teamCode;
                const memberText = `${p.memberCount} ${p.memberCount === 1 ? "Member" : "Members"}`;
                const teamSubtext = p.teamName?.trim()
                  ? `${p.teamCode} • ${memberText}`
                  : memberText;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/75 transition-colors">
                    {/* Team (Primary) */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{primaryTeamLabel}</div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">{teamSubtext}</div>
                    </td>

                    {/* Project Title & Domain */}
                    <td className="py-3 px-4 max-w-sm">
                      <div className="font-medium text-slate-900 truncate" title={p.title}>
                        {p.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {!selectedWindow && p.academicTrackName ? `${p.academicTrackName} • ` : ""}
                        {p.domainTag || "Core"}
                      </div>
                    </td>

                    {/* Guide */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      {p.guideName ? (
                        <span className="font-medium text-slate-800">{p.guideName}</span>
                      ) : (
                        <Badge variant="warning" size="sm">
                          Unassigned
                        </Badge>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Badge variant={statusVariant} size="sm" dot>
                        {formatStatusLabel(p.status)}
                      </Badge>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setInspectingProject(p)}
                          leftIcon={<Eye className="h-3.5 w-3.5 text-slate-600" />}
                          className="h-7 text-xs"
                        >
                          Details
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setAssigningProject(p)}
                          className="h-7 text-xs text-brand-primary hover:bg-emerald-50"
                        >
                          {p.guideUserId ? "Reassign" : "Assign"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty State */}
        {sortedProjects.length === 0 && !loading && (
          <div className="p-8">
            <EmptyState
              title={isAnyFilterActive ? "No Projects Match Filter Criteria" : "No Registered Projects"}
              description={
                isAnyFilterActive
                  ? "Adjust search keywords or clear status and track filters to view registered teams."
                  : "Student capstone projects will populate once teams complete track registration."
              }
              actionLabel={isAnyFilterActive ? "Clear All Filters" : undefined}
              onAction={isAnyFilterActive ? handleClearFilters : undefined}
            />
          </div>
        )}

        {/* Table Pagination */}
        <HodTablePagination
          currentPage={currentPage}
          totalItems={sortedProjects.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </Card>
          )}
        </>
      )}

      {/* Project Details Slide-Over Drawer */}
      <ProjectDetailsDrawer
        project={inspectingProject}
        onClose={() => setInspectingProject(null)}
        onAssignGuide={(proj) => {
          setInspectingProject(null);
          setAssigningProject(proj);
        }}
      />

      {/* Guide Allocation / Reassignment Modal */}
      <AssignGuideModal
        project={assigningProject}
        faculty={faculty}
        isOpen={!!assigningProject}
        onClose={() => setAssigningProject(null)}
        onSuccess={(msg) => {
          showToast(msg);
          loadData();
        }}
      />

      {/* Edit Rules & Deadlines Modal */}
      <HodEditWindowModal
        track={selectedWindow}
        faculty={faculty}
        isOpen={editingWindowOpen}
        onClose={() => setEditingWindowOpen(false)}
        onSuccess={() => {
          showToast("Project window updated successfully.");
          loadData();
        }}
      />
    </div>
  );
};
