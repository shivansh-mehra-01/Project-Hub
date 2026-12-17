"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  Plus,
  Clock,
  MapPin,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  RotateCcw,
  Search,
  Eye,
  Users,
  UserCheck,
  UserCog,
  SlidersHorizontal,
} from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { Button } from "@/design-system/components/Button";
import { Badge } from "@/design-system/components/Badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/design-system/components/Card";
import { Input } from "@/design-system/components/Input";
import { Textarea } from "@/design-system/components/Textarea";
import { Modal } from "@/design-system/components/Modal";
import { SearchableSelect } from "@/design-system/components/SearchableSelect";
import { SdgMultiSelect } from "@/design-system/components/SdgMultiSelect";
import { SlideOverDrawer } from "@/design-system/components/SlideOverDrawer";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import { PREDEFINED_DOMAINS, formatSdgLabel } from "@/features/shared/projectIdeaCatalog";
import { EvaluationPlanEditor } from "@/features/shared/EvaluationPlanEditor";
import { dynamicEvalApi, BatchTeamProgressDto } from "@/lib/api/dynamicEvalApi";
import { coordinatorApi, getUserProfile, authApi } from "@/lib/api";
import { BulkIdeaPreviewResponse, ExceptionActionType, ProjectIdeaItemDto, ProjectProposalDto, UserProfileDto, VivaPanelDto } from "@/lib/api/types";
import { showToast } from "@/lib/toast";

interface DepartmentFacultyItem {
  id: string;
  fullName: string;
  designation?: string;
  currentMentoredTeams: number;
  maxMentorTeams: number;
  isAvailable: boolean;
}

export const CoordinatorView: React.FC = () => {
  useDashboardHeader({ title: "Coordinator" });
  const router = useRouter();
  const searchParams = useSearchParams();

  const [profile, setProfile] = useState<UserProfileDto | null>(() => getUserProfile());
  const paramTab = searchParams?.get("tab");
  const activeSubTab: "teams" | "ideas" | "progress" | "panels" | "reports" =
    paramTab === "ideas" || paramTab === "progress" || paramTab === "panels" || paramTab === "reports"
      ? paramTab
      : "teams";
  const setActiveSubTab = (tab: "teams" | "ideas" | "progress" | "panels" | "reports") => {
    router.replace(`/coordinator?tab=${tab}`, { scroll: false });
  };

  const [progressTrackId, setProgressTrackId] = useState("");
  const [batchProgress, setBatchProgress] = useState<BatchTeamProgressDto[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);

  const [teams, setTeams] = useState<ProjectProposalDto[]>([]);
  const [projectIdeas, setProjectIdeas] = useState<ProjectIdeaItemDto[]>([]);
  const [faculty, setFaculty] = useState<DepartmentFacultyItem[]>([]);
  const [panels, setPanels] = useState<VivaPanelDto[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Approved Idea (Single & Bulk Excel) & Idea Revision modals
  const [isAddIdeaOpen, setIsAddIdeaOpen] = useState(false);
  const [newIdeaTitle, setNewIdeaTitle] = useState("");
  const [newIdeaProblem, setNewIdeaProblem] = useState("");
  const [newIdeaSolution, setNewIdeaSolution] = useState("");
  const [newIdeaDomain, setNewIdeaDomain] = useState("");
  const [newIdeaPrimarySdg, setNewIdeaPrimarySdg] = useState("");
  const [newIdeaSecondarySdgs, setNewIdeaSecondarySdgs] = useState<string[]>([]);
  const [savingIdea, setSavingIdea] = useState(false);

  const ideaExcelInputRef = useRef<HTMLInputElement>(null);
  const [isBulkIdeaOpen, setIsBulkIdeaOpen] = useState(false);
  const [bulkPreview, setBulkPreview] = useState<BulkIdeaPreviewResponse | null>(null);
  const [bulkPreviewLoading, setBulkPreviewLoading] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const [revisionIdea, setRevisionIdea] = useState<ProjectIdeaItemDto | null>(null);
  const [revisionRemarks, setRevisionRemarks] = useState("");

  // Exception / Override Drawer
  const [overrideTeam, setOverrideTeam] = useState<ProjectProposalDto | null>(null);
  const [overrideType, setOverrideType] = useState<ExceptionActionType>("ReassignGuide");
  const [overrideNewGuideId, setOverrideNewGuideId] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [submittingOverride, setSubmittingOverride] = useState(false);

  // Proposal Return Modal
  const [returnTargetTeam, setReturnTargetTeam] = useState<ProjectProposalDto | null>(null);
  const [returnRemarks, setReturnRemarks] = useState("");

  // Teams & Approvals Filters & Detail Drawer
  const [teamsError, setTeamsError] = useState<string | null>(null);
  const [teamSearch, setTeamSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState<"all" | "pending" | "needs_guide">("all");
  const [teamTrackFilter, setTeamTrackFilter] = useState("all");
  const [teamStatusFilter, setTeamStatusFilter] = useState("all");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [approvingTeamId, setApprovingTeamId] = useState<string | null>(null);

  // Assign / Change Guide Modal
  const [guideModalTeam, setGuideModalTeam] = useState<ProjectProposalDto | null>(null);
  const [selectedGuideId, setSelectedGuideId] = useState("");
  const [guideAssignReason, setGuideAssignReason] = useState("");
  const [guideSearch, setGuideSearch] = useState("");
  const [assigningGuide, setAssigningGuide] = useState(false);

  // Schedule Panel Modal
  const [isNewPanelModalOpen, setIsNewPanelModalOpen] = useState(false);
  const [newPanelName, setNewPanelName] = useState("");
  const [newPanelVenue, setNewPanelVenue] = useState("");
  const [newPanelDate, setNewPanelDate] = useState("");
  const [selectedEvaluators, setSelectedEvaluators] = useState<string[]>([""]);
  const [newSelectedTeamId, setNewSelectedTeamId] = useState("");
  const [schedulingPanel, setSchedulingPanel] = useState(false);

  // Export Marksheet
  const [downloadingMarksheet, setDownloadingMarksheet] = useState(false);

  const loadAll = useCallback(async () => {
    setTeamsError(null);
    try {
      const [teamsRes, ideasRes, facRes, panelsRes] = await Promise.all([
        coordinatorApi.getTeams().catch((err) => {
          setTeamsError(err instanceof Error ? err.message : "Failed to load teams.");
          return [] as ProjectProposalDto[];
        }),
        coordinatorApi.getProjectIdeas().catch(() => [] as ProjectIdeaItemDto[]),
        coordinatorApi.getFaculty().catch(() => [] as DepartmentFacultyItem[]),
        coordinatorApi.getPanels().catch(() => [] as VivaPanelDto[]),
      ]);
      setTeams(teamsRes || []);
      setProjectIdeas(ideasRes || []);
      setFaculty(facRes || []);
      setPanels(panelsRes || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!profile) {
      authApi.session().then((res) => {
        if (active && res.authenticated && res.user) setProfile(res.user);
      }).catch(() => {});
    }
    Promise.all([
      coordinatorApi.getTeams().catch(() => [] as ProjectProposalDto[]),
      coordinatorApi.getProjectIdeas().catch(() => [] as ProjectIdeaItemDto[]),
      coordinatorApi.getFaculty().catch(() => [] as DepartmentFacultyItem[]),
      coordinatorApi.getPanels().catch(() => [] as VivaPanelDto[]),
    ])
      .then(([teamsRes, ideasRes, facRes, panelsRes]) => {
        if (!active) return;
        setTeams(teamsRes || []);
        setProjectIdeas(ideasRes || []);
        setFaculty(facRes || []);
        setPanels(panelsRes || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile]);

  const departmentId = profile?.departmentId || "";

  const openGuideModal = (team: ProjectProposalDto) => {
    setGuideModalTeam(team);
    setSelectedGuideId(team.guideUserId || team.preferredGuideUserId || "");
    setGuideAssignReason("");
    setGuideSearch("");
  };

  const handleSubmitGuideAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guideModalTeam || !selectedGuideId) return;
    setAssigningGuide(true);
    try {
      await coordinatorApi.assignGuide(guideModalTeam.teamId, {
        guideUserId: selectedGuideId,
        reason: guideAssignReason.trim() || undefined,
      });
      showToast(guideModalTeam.guideUserId ? "Faculty guide updated." : "Faculty guide assigned.", "success");
      setGuideModalTeam(null);
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to assign guide.", "error");
    } finally {
      setAssigningGuide(false);
    }
  };

  const handleApproveTeam = async (teamId: string) => {
    setApprovingTeamId(teamId);
    try {
      const res = await coordinatorApi.approveTeam(teamId);
      showToast(res.message || "Team approved. Project lifecycle is now active.", "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to approve team.", "error");
    } finally {
      setApprovingTeamId(null);
    }
  };

  const handleReturnProposal = async () => {
    if (!returnTargetTeam || !returnRemarks.trim()) {
      showToast("Revision remarks are required.", "error");
      return;
    }
    try {
      await coordinatorApi.returnTeam(returnTargetTeam.teamId, returnRemarks.trim());
      setReturnTargetTeam(null);
      setReturnRemarks("");
      showToast("Team returned for revision.", "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to return team.", "error");
    }
  };

  const handleAddApprovedIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newIdeaTitle.trim().length < 5 || newIdeaProblem.trim().length < 10 || newIdeaSolution.trim().length < 10) {
      showToast("Title (min 5 chars), Problem Statement (min 10 chars), and Proposed Solution (min 10 chars) are required.", "error");
      return;
    }
    if (!newIdeaDomain) {
      showToast("Please select a Domain.", "error");
      return;
    }
    try {
      setSavingIdea(true);
      await coordinatorApi.addExistingProjectIdea({
        title: newIdeaTitle.trim(),
        problemStatement: newIdeaProblem.trim(),
        proposedSolution: newIdeaSolution.trim(),
        domainTag: newIdeaDomain,
        sdgCode: newIdeaPrimarySdg || undefined,
        secondarySdgCodes: newIdeaSecondarySdgs.length > 0 ? newIdeaSecondarySdgs : undefined,
      });
      setIsAddIdeaOpen(false);
      setNewIdeaTitle("");
      setNewIdeaProblem("");
      setNewIdeaSolution("");
      setNewIdeaDomain("");
      setNewIdeaPrimarySdg("");
      setNewIdeaSecondarySdgs([]);
      showToast("Approved project idea added.", "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to add project idea.", "error");
    } finally {
      setSavingIdea(false);
    }
  };

  const handleDownloadIdeasTemplate = async () => {
    try {
      const blob = await coordinatorApi.downloadProjectIdeasTemplateBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "Project_Ideas_Template.xlsx";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to download Excel template.", "error");
    }
  };

  const handleIdeaExcelSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setBulkPreviewLoading(true);
      setBulkError(null);
      const preview = await coordinatorApi.previewBulkProjectIdeas(file);
      setBulkPreview(preview);
    } catch (err: unknown) {
      setBulkPreview(null);
      setBulkError(err instanceof Error ? err.message : "Failed to parse Excel file.");
    } finally {
      setBulkPreviewLoading(false);
      e.target.value = "";
    }
  };

  const handleConfirmBulkImport = async () => {
    if (!bulkPreview || bulkPreview.validRows === 0 || bulkPreview.invalidRows > 0) return;
    try {
      setBulkImporting(true);
      setBulkError(null);
      await coordinatorApi.bulkImportProjectIdeas({
        ideas: bulkPreview.rows.map((r) => ({
          title: r.title,
          problemStatement: r.problemStatement,
          proposedSolution: r.proposedSolution,
          domainTag: r.domainTag,
          sdgCode: r.sdgCode || undefined,
          secondarySdgCodes: r.secondarySdgCodes.length > 0 ? r.secondarySdgCodes : undefined,
        })),
      });
      setIsBulkIdeaOpen(false);
      setBulkPreview(null);
      showToast(`Imported ${bulkPreview.validRows} approved project idea(s).`, "success");
      await loadAll();
    } catch (err: unknown) {
      setBulkError(err instanceof Error ? err.message : "Failed to import project ideas.");
    } finally {
      setBulkImporting(false);
    }
  };

  const handleApproveIdea = async (ideaId: string) => {
    try {
      await coordinatorApi.reviewProjectIdea(ideaId, { isApproved: true });
      showToast("Project idea approved. Student can now form a team.", "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to approve idea.", "error");
    }
  };

  const handleRequestIdeaRevision = async () => {
    if (!revisionIdea || revisionRemarks.trim().length < 5) {
      showToast("Please provide at least 5 characters of feedback.", "error");
      return;
    }
    try {
      await coordinatorApi.reviewProjectIdea(revisionIdea.id, {
        isApproved: false,
        remarks: revisionRemarks.trim(),
      });
      setRevisionIdea(null);
      setRevisionRemarks("");
      showToast("Revision requested for project idea.", "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to request revision.", "error");
    }
  };

  const targetTeam = teams.find((t) => t.teamId === newSelectedTeamId);
  const hasConflict = Boolean(
    targetTeam?.guideUserId && selectedEvaluators.includes(targetTeam.guideUserId)
  );

  const handleSchedulePanel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasConflict) return;
    const evaluatorUserIds = Array.from(new Set(selectedEvaluators.filter(Boolean)));
    if (evaluatorUserIds.length === 0) {
      showToast("Select at least one evaluator.", "error");
      return;
    }
    setSchedulingPanel(true);
    try {
      await coordinatorApi.schedulePanel({
        departmentId,
        academicTrackId:
          progressTrackId ||
          projectIdeas.find((i) => i.academicTrackId)?.academicTrackId ||
          "00000000-0000-0000-0000-000000000000",
        panelName: newPanelName.trim(),
        scheduledAtUtc: newPanelDate ? new Date(newPanelDate).toISOString() : new Date().toISOString(),
        roomOrLink: newPanelVenue.trim(),
        evaluatorUserIds,
      });
      setIsNewPanelModalOpen(false);
      setNewPanelName("");
      setNewPanelVenue("");
      setNewPanelDate("");
      setSelectedEvaluators([""]);
      setNewSelectedTeamId("");
      showToast("Viva panel scheduled.", "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to schedule panel.", "error");
    } finally {
      setSchedulingPanel(false);
    }
  };

  const handleSubmitOverride = async () => {
    if (!overrideTeam || overrideReason.trim().length < 15) return;
    setSubmittingOverride(true);
    try {
      await coordinatorApi.createException({
        departmentId,
        projectTeamId: overrideTeam.teamId,
        actionType: overrideType,
        reason: overrideReason.trim(),
        previousValueJson: JSON.stringify({ currentGuide: overrideTeam.guideName }),
        newValueJson: JSON.stringify({ newGuideId: overrideNewGuideId }),
      });
      setOverrideTeam(null);
      setOverrideReason("");
      showToast("Exception request submitted to HOD.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to submit exception.", "error");
    } finally {
      setSubmittingOverride(false);
    }
  };

  const handleExportMarksheet = async () => {
    setDownloadingMarksheet(true);
    try {
      const blob = await coordinatorApi.exportMarksheetCsvBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Project_Marksheet_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast("Marksheet exported.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Export failed.", "error");
    } finally {
      setDownloadingMarksheet(false);
    }
  };

  const handleExportTeamsCsv = () => {
    const header = "Team Code,Project Title,Domain,Guide,Status,Members\n";
    const rows = teams
      .map(
        (t) =>
          `"${t.teamCode}","${t.title.replace(/"/g, '""')}","${t.domainTag || ""}","${
            t.guideName || "Unassigned"
          }","${t.status}",${t.memberCount}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Department_Teams_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const pendingIdeasCount = projectIdeas.filter((i) => i.status === "PendingApproval").length;

  const teamCounts = useMemo(() => ({
    all: teams.length,
    pending: teams.filter((t) => t.status === "PendingCoordinator").length,
    needsGuide: teams.filter((t) => !t.guideUserId).length,
    active: teams.filter((t) => t.status === "ActiveBuild" || t.status === "ReadyForViva" || t.status === "Completed").length,
    early: teams.filter((t) => t.status === "Draft" || t.status === "PendingGuide").length,
  }), [teams]);

  const trackOptions = useMemo(() => {
    const names = Array.from(new Set(teams.map((t) => t.trackName).filter((n): n is string => Boolean(n))));
    return names.sort();
  }, [teams]);

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teams.filter((t) => {
      if (teamFilter === "pending" && t.status !== "PendingCoordinator") return false;
      if (teamFilter === "needs_guide" && Boolean(t.guideUserId)) return false;
      if (teamTrackFilter !== "all" && t.trackName !== teamTrackFilter) return false;
      if (teamStatusFilter !== "all" && t.status !== teamStatusFilter) return false;
      if (!q) return true;
      const memberMatch = t.members?.some(
        (m) => m.fullName.toLowerCase().includes(q) || m.enrollmentNumber.toLowerCase().includes(q)
      );
      return (
        t.teamCode.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.domainTag || "").toLowerCase().includes(q) ||
        (t.guideName || "").toLowerCase().includes(q) ||
        Boolean(memberMatch)
      );
    });
  }, [teams, teamFilter, teamTrackFilter, teamStatusFilter, teamSearch]);

  const selectedTeamForDetails = useMemo(
    () => (selectedTeamId ? teams.find((t) => t.teamId === selectedTeamId) ?? null : null),
    [teams, selectedTeamId]
  );

  const getTeamStatusMeta = (status: ProjectProposalDto["status"]) => {
    switch (status) {
      case "PendingCoordinator":
        return { label: "Needs Approval", variant: "warning" as const };
      case "ActiveBuild":
        return { label: "Active Build", variant: "success" as const };
      case "PendingGuide":
        return { label: "Guide Review", variant: "neutral" as const };
      case "PendingHOD":
        return { label: "HOD Review", variant: "warning" as const };
      case "ReadyForViva":
        return { label: "Ready for Viva", variant: "success" as const };
      case "Completed":
        return { label: "Completed", variant: "success" as const };
      case "Archived":
        return { label: "Archived", variant: "neutral" as const };
      default:
        return { label: "Draft", variant: "neutral" as const };
    }
  };

  const tabs: { id: "teams" | "ideas" | "progress" | "panels" | "reports"; label: string }[] = [
    { id: "teams", label: `Teams & Approvals (${teamCounts.pending > 0 ? `${teamCounts.pending} pending` : teams.length})` },
    { id: "ideas", label: `Project Ideas (${pendingIdeasCount > 0 ? `${pendingIdeasCount} pending` : projectIdeas.length})` },
    { id: "progress", label: "Batch Progress & Plan" },
    { id: "panels", label: `Viva Panels (${panels.length})` },
    { id: "reports", label: "Exports & Marksheets" },
  ];

  const availableTracks = useMemo(() => {
    const map = new Map<string, string>();
    for (const idea of projectIdeas) {
      if (idea.academicTrackId && !map.has(idea.academicTrackId)) {
        map.set(idea.academicTrackId, idea.trackName || "Project Track");
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [projectIdeas]);

  const effectiveProgressTrackId = progressTrackId || availableTracks[0]?.id || "";

  useEffect(() => {
    if (activeSubTab !== "progress" || !effectiveProgressTrackId) return;
    let active = true;
    setBatchLoading(true);
    dynamicEvalApi
      .getBatchProgress(effectiveProgressTrackId)
      .then((res) => {
        if (active) setBatchProgress(res || []);
      })
      .catch(() => {
        if (active) setBatchProgress([]);
      })
      .finally(() => {
        if (active) setBatchLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSubTab, effectiveProgressTrackId]);

  return (
    <div className="space-y-5">
      {/* Tab 1: Teams & Approvals */}
      {activeSubTab === "teams" && (
        <div className="space-y-4">
          {/* 1. Page Header */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Teams &amp; Approvals</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Review team proposals, allocate faculty guides, and manage department approvals.
              </p>
            </div>
            {(teamTrackFilter !== "all" ? teamTrackFilter : trackOptions[0]) && (
              <Badge variant="neutral" size="sm">
                {teamTrackFilter !== "all" ? teamTrackFilter : trackOptions[0]}
              </Badge>
            )}
          </div>

          {/* 2. Compact Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setTeamFilter("pending")}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                teamFilter === "pending"
                  ? "bg-amber-50/70 border-amber-300"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Needs Approval</div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{teamCounts.pending}</div>
            </button>
            <button
              type="button"
              onClick={() => setTeamFilter("needs_guide")}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                teamFilter === "needs_guide"
                  ? "bg-brand-primary/5 border-brand-primary/40"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Needs Guide</div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{teamCounts.needsGuide}</div>
            </button>
            <button
              type="button"
              onClick={() => setTeamFilter("all")}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                teamFilter === "all"
                  ? "bg-slate-50 border-slate-300"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Teams</div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{teamCounts.all}</div>
            </button>
          </div>

          {/* 3. Team Work Queue */}
          <Card>
            <CardHeader className="space-y-3 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {(
                    [
                      { id: "pending", label: `Needs Review (${teamCounts.pending})` },
                      { id: "needs_guide", label: `Needs Guide (${teamCounts.needsGuide})` },
                      { id: "all", label: `All Teams (${teamCounts.all})` },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setTeamFilter(pill.id)}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                        teamFilter === pill.id
                          ? "bg-brand-primary text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder="Search code, title, member..."
                      className="h-8 w-52 sm:w-60 rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant={showAdvancedFilters ? "primary" : "secondary"}
                    onClick={() => setShowAdvancedFilters((v) => !v)}
                    leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                  >
                    Filters
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleExportTeamsCsv}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    Export CSV
                  </Button>
                </div>
              </div>

              {showAdvancedFilters && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                  {trackOptions.length > 0 && (
                    <select
                      value={teamTrackFilter}
                      onChange={(e) => setTeamTrackFilter(e.target.value)}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                    >
                      <option value="all">All Tracks</option>
                      {trackOptions.map((track) => (
                        <option key={track} value={track}>
                          {track}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    value={teamStatusFilter}
                    onChange={(e) => setTeamStatusFilter(e.target.value)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Draft">Draft</option>
                    <option value="PendingGuide">Guide Review</option>
                    <option value="PendingCoordinator">Needs Approval</option>
                    <option value="PendingHOD">HOD Review</option>
                    <option value="ActiveBuild">Active Build</option>
                    <option value="ReadyForViva">Ready for Viva</option>
                    <option value="Completed">Completed</option>
                  </select>
                  {(teamTrackFilter !== "all" || teamStatusFilter !== "all" || teamSearch) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setTeamTrackFilter("all");
                        setTeamStatusFilter("all");
                        setTeamSearch("");
                      }}
                    >
                      Reset
                    </Button>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {loading ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading department teams...</div>
              ) : teamsError ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-xs text-red-600 font-medium">{teamsError}</p>
                  <Button size="sm" variant="secondary" onClick={loadAll}>
                    Retry
                  </Button>
                </div>
              ) : teams.length === 0 ? (
                <div className="p-6">
                  <EmptyState title="No teams yet" description="Student teams will appear here once created." />
                </div>
              ) : filteredTeams.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs text-slate-500">No teams match the current search or filter.</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setTeamSearch("");
                      setTeamFilter("all");
                      setTeamTrackFilter("all");
                      setTeamStatusFilter("all");
                    }}
                  >
                    Clear Filters
                  </Button>
                </div>
              ) : (
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Team / Project</th>
                      <th className="py-2.5 px-4 font-semibold">Members</th>
                      <th className="py-2.5 px-4 font-semibold">Guide</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredTeams.map((t) => {
                      const statusMeta = getTeamStatusMeta(t.status);
                      const assignedFaculty = t.guideUserId
                        ? faculty.find((f) => f.id === t.guideUserId)
                        : undefined;

                      return (
                        <tr key={t.teamId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 max-w-sm align-top">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-brand-primary">{t.teamCode}</span>
                              {t.trackName && (
                                <span className="text-[11px] text-slate-400 truncate">{t.trackName}</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedTeamId(t.teamId)}
                              className="font-semibold text-slate-900 hover:text-brand-primary text-left truncate block w-full mt-0.5 cursor-pointer"
                            >
                              {t.title}
                            </button>
                            <div className="text-[11px] text-slate-500 truncate">{t.domainTag}</div>
                          </td>
                          <td className="py-3 px-4 align-top tabular-nums text-slate-700">
                            {t.memberCount} {t.memberCount === 1 ? "member" : "members"}
                          </td>
                          <td className="py-3 px-4 align-top">
                            {t.guideUserId && t.guideName ? (
                              <div className="flex items-center justify-between gap-2 max-w-[210px]">
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-800 truncate">{t.guideName}</div>
                                  {assignedFaculty && (
                                    <div className="text-[11px] text-slate-500 tabular-nums">
                                      Load: {assignedFaculty.currentMentoredTeams}/{assignedFaculty.maxMentorTeams}
                                    </div>
                                  )}
                                </div>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openGuideModal(t)}
                                  leftIcon={<UserCog className="h-3 w-3" />}
                                >
                                  Change
                                </Button>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => openGuideModal(t)}
                                  leftIcon={<UserCheck className="h-3 w-3" />}
                                >
                                  Assign Guide
                                </Button>
                                {t.preferredGuideName && (
                                  <div
                                    className={`text-[11px] truncate max-w-[200px] ${
                                      t.guidePreferenceStatus === "Accepted"
                                        ? "font-medium text-emerald-700"
                                        : "text-amber-700"
                                    }`}
                                    title={t.preferredGuideName}
                                  >
                                    {t.guidePreferenceStatus === "Accepted"
                                      ? `Guide Pre-Approved: ${t.preferredGuideName} ✓`
                                      : `Requested: ${t.preferredGuideName}`}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 align-top">
                            <Badge variant={statusMeta.variant} size="sm">
                              {statusMeta.label}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right align-top">
                            <div className="flex items-center justify-end gap-1.5">
                              {t.status === "PendingCoordinator" && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    isLoading={approvingTeamId === t.teamId}
                                    onClick={() => handleApproveTeam(t.teamId)}
                                    leftIcon={<CheckCircle2 className="h-3 w-3" />}
                                  >
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => {
                                      setReturnTargetTeam(t);
                                      setReturnRemarks("");
                                    }}
                                    leftIcon={<RotateCcw className="h-3 w-3" />}
                                  >
                                    Return
                                  </Button>
                                </>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedTeamId(t.teamId)}
                                leftIcon={<Eye className="h-3 w-3" />}
                              >
                                View
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Project Ideas (Approvals & Approved Idea Bank) */}
      {activeSubTab === "ideas" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <CardTitle className="text-base">Project Ideas &amp; Approvals</CardTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<UploadCloud className="h-3.5 w-3.5" />}
                onClick={() => {
                  setBulkPreview(null);
                  setBulkError(null);
                  setIsBulkIdeaOpen(true);
                }}
              >
                Bulk Upload (Excel)
              </Button>
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setIsAddIdeaOpen(true)}
              >
                Add Approved Idea
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {projectIdeas.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No project ideas yet"
                  description="Add pre-approved ideas for students to choose from, or review ideas submitted by students."
                />
              </div>
            ) : (
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Idea</th>
                    <th className="py-2.5 px-4 font-semibold">Source</th>
                    <th className="py-2.5 px-4 font-semibold">Submitted By</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {projectIdeas.map((idea) => (
                    <tr key={idea.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-semibold text-slate-900">{idea.title}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{idea.abstract}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {idea.domainTag} • {idea.sdgCode}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="neutral" size="sm">
                          {idea.source === "Existing" ? "Existing Idea" : "Student Idea"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{idea.submittedByName || "Coordinator"}</td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            idea.status === "Approved"
                              ? "success"
                              : idea.status === "PendingApproval"
                              ? "warning"
                              : "danger"
                          }
                          size="sm"
                        >
                          {idea.status === "PendingApproval"
                            ? "Pending Approval"
                            : idea.status === "RevisionRequested"
                            ? "Revision Requested"
                            : idea.claimedByTeamId
                            ? "Claimed by Team"
                            : "Approved"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {idea.status === "PendingApproval" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => handleApproveIdea(idea.id)}
                              leftIcon={<CheckCircle2 className="h-3 w-3" />}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setRevisionIdea(idea);
                                setRevisionRemarks("");
                              }}
                              leftIcon={<RotateCcw className="h-3 w-3" />}
                            >
                              Request Revision
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {idea.claimedByTeamId ? "In Team Formation" : "Ready"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 3: Batch Progress & Evaluation Plan */}
      {activeSubTab === "progress" && (
        <div className="space-y-4">
          {isPlanModalOpen && effectiveProgressTrackId ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Evaluation Plan</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Configure assessment phases, criteria and evaluator roles.
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setIsPlanModalOpen(false)}>
                  ← Back to Batch Progress
                </Button>
              </div>
              <EvaluationPlanEditor
                trackId={effectiveProgressTrackId}
                onSaved={() => {
                  setIsPlanModalOpen(false);
                  loadAll();
                }}
              />
            </div>
          ) : (
            <>
              <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-slate-700">Project Track:</span>
                  {availableTracks.length > 0 ? (
                    <select
                      value={effectiveProgressTrackId}
                      onChange={(e) => setProgressTrackId(e.target.value)}
                      className="h-8 text-xs border border-slate-200 rounded-md px-2.5 bg-white"
                    >
                      {availableTracks.map((tr) => (
                        <option key={tr.id} value={tr.id}>{tr.name}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs text-slate-500">No active tracks with teams yet</span>
                  )}
                </div>
                {effectiveProgressTrackId && (
                  <Button size="sm" variant="primary" onClick={() => setIsPlanModalOpen(true)}>
                    Edit Evaluation Plan
                  </Button>
                )}
              </Card>

              <Card>
                <CardContent className="p-0 overflow-x-auto">
                  {batchLoading ? (
                    <p className="py-10 text-center text-xs text-slate-500">Loading batch progress...</p>
                  ) : batchProgress.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500">No teams found for this track.</p>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2.5 px-4 font-semibold">Team</th>
                          <th className="py-2.5 px-4 font-semibold">Guide</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                          <th className="py-2.5 px-4 font-semibold">Verified Logs</th>
                          <th className="py-2.5 px-4 font-semibold">Deliverables</th>
                          <th className="py-2.5 px-4 font-semibold">Evaluations</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {batchProgress.map((row) => (
                          <tr key={row.teamId} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4">
                              <div className="font-semibold text-slate-900">{row.title}</div>
                              <div className="text-[11px] font-mono text-slate-500">{row.teamCode} · {row.memberCount} members</div>
                            </td>
                            <td className="py-2.5 px-4 text-slate-700">{row.guideName || "Unassigned"}</td>
                            <td className="py-2.5 px-4">
                              <Badge variant={row.status === "ActiveBuild" ? "success" : "neutral"} size="sm">
                                {row.status}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-4 font-mono">{row.verifiedLogsCount}</td>
                            <td className="py-2.5 px-4 font-mono">
                              {row.approvedSubmissionsCount} / {row.requiredSubmissionsCount}
                            </td>
                            <td className="py-2.5 px-4 font-mono">
                              {row.completedEvaluationsCount} / {row.totalPhasesCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* Tab 4: Viva Panels */}
      {activeSubTab === "panels" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Viva Review Panels</CardTitle>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsNewPanelModalOpen(true)}
            >
              Schedule Panel
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {panels.length === 0 ? (
              <EmptyState
                title="No Viva Panels Scheduled"
                description="Schedule a panel to assign evaluators and a venue."
              />
            ) : (
              panels.map((p) => (
                <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold bg-brand-primary text-white px-2 py-0.5 rounded">
                        {p.panelName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {p.roomOrLink || "TBD"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {p.scheduledAtUtc ? new Date(p.scheduledAtUtc).toLocaleString() : "TBD"}
                      </span>
                    </div>
                  </div>
                  <div className="text-slate-600">
                    <strong>Evaluators:</strong>{" "}
                    {p.evaluatorNames?.length ? p.evaluatorNames.join(", ") : "None assigned"}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 4: Exports */}
      {activeSubTab === "reports" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-6 w-6 text-emerald-700 shrink-0" />
              <div>
                <div className="text-sm font-bold text-slate-900">Department Teams (.csv)</div>
                <div className="text-xs text-slate-500">All teams, domains, guides, and statuses</div>
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={handleExportTeamsCsv} leftIcon={<Download className="h-3.5 w-3.5" />}>
              Export
            </Button>
          </Card>

          <Card className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-6 w-6 text-blue-700 shrink-0" />
              <div>
                <div className="text-sm font-bold text-slate-900">Examination Marksheet (.csv)</div>
                <div className="text-xs text-slate-500">Consolidated evaluation marks</div>
              </div>
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={handleExportMarksheet}
              isLoading={downloadingMarksheet}
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              Export
            </Button>
          </Card>
        </div>
      )}

      {/* Return Proposal Modal */}
      <Modal
        isOpen={Boolean(returnTargetTeam)}
        onClose={() => setReturnTargetTeam(null)}
        title={`Return Proposal: ${returnTargetTeam?.teamCode || ""}`}
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button variant="ghost" size="sm" onClick={() => setReturnTargetTeam(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleReturnProposal}>
              Return for Revision
            </Button>
          </div>
        }
      >
        <Textarea
          label="Revision Remarks *"
          rows={3}
          value={returnRemarks}
          onChange={(e) => setReturnRemarks(e.target.value)}
          placeholder="Specify required revisions..."
        />
      </Modal>

      {/* Schedule Viva Panel Modal */}
      <Modal
        isOpen={isNewPanelModalOpen}
        onClose={() => setIsNewPanelModalOpen(false)}
        title="Schedule Viva Panel"
        maxWidth="lg"
      >
        <form onSubmit={handleSchedulePanel} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Panel Name *"
              value={newPanelName}
              onChange={(e) => setNewPanelName(e.target.value)}
              placeholder="e.g. Panel A"
              required
            />
            <Input
              label="Venue / Link *"
              value={newPanelVenue}
              onChange={(e) => setNewPanelVenue(e.target.value)}
              placeholder="e.g. Seminar Hall 2"
              required
            />
          </div>

          <Input
            label="Date & Time *"
            type="datetime-local"
            value={newPanelDate}
            onChange={(e) => setNewPanelDate(e.target.value)}
            required
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block font-semibold text-slate-700">
                Panel Evaluators ({selectedEvaluators.filter(Boolean).length} selected)
              </label>
              <button
                type="button"
                onClick={() => setSelectedEvaluators((prev) => [...prev, ""])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                + Add Evaluator
              </button>
            </div>

            <div className="space-y-2">
              {selectedEvaluators.map((val, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={val}
                    onChange={(e) => {
                      const next = [...selectedEvaluators];
                      next[idx] = e.target.value;
                      setSelectedEvaluators(next);
                    }}
                    className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="">Select Evaluator {idx + 1}...</option>
                    {faculty.map((f) => {
                      const usedElsewhere = selectedEvaluators.some(
                        (other, oIdx) => oIdx !== idx && other === f.id
                      );
                      return (
                        <option key={f.id} value={f.id} disabled={usedElsewhere}>
                          {f.fullName}{usedElsewhere ? " (Already selected)" : ""}
                        </option>
                      );
                    })}
                  </select>
                  {selectedEvaluators.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedEvaluators((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="h-9 px-2.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-xs font-semibold cursor-pointer"
                      title="Remove evaluator"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Conflict Check Team (Optional)</label>
            <select
              value={newSelectedTeamId}
              onChange={(e) => setNewSelectedTeamId(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5"
            >
              <option value="">Select Team...</option>
              {teams.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.teamCode} — {t.title} ({t.guideName || "No Guide"})
                </option>
              ))}
            </select>
          </div>

          {hasConflict ? (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
              <span>Conflict of interest: a selected evaluator is the guide for {targetTeam?.teamCode}.</span>
            </div>
          ) : targetTeam ? (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>No guide conflict for {targetTeam.teamCode}.</span>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button size="sm" variant="secondary" type="button" onClick={() => setIsNewPanelModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" disabled={hasConflict || schedulingPanel} isLoading={schedulingPanel}>
              Schedule Panel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Team & Proposal Details Drawer */}
      <SlideOverDrawer
        isOpen={Boolean(selectedTeamForDetails)}
        onClose={() => setSelectedTeamId(null)}
        title={selectedTeamForDetails ? `${selectedTeamForDetails.teamCode} — Team Details` : "Team Details"}
        subtitle={selectedTeamForDetails?.trackName || "Department Project Team"}
        footer={
          selectedTeamForDetails ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              {selectedTeamForDetails.status !== "Archived" && selectedTeamForDetails.status !== "Completed" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const target = selectedTeamForDetails;
                    setSelectedTeamId(null);
                    setOverrideTeam(target);
                    setOverrideNewGuideId(target.guideUserId || "");
                    setOverrideReason("");
                  }}
                >
                  Raise Exception
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                {selectedTeamForDetails.status === "PendingCoordinator" && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                      onClick={() => {
                        const target = selectedTeamForDetails;
                        setSelectedTeamId(null);
                        setReturnTargetTeam(target);
                        setReturnRemarks("");
                      }}
                    >
                      Return for Changes
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      isLoading={approvingTeamId === selectedTeamForDetails.teamId}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => handleApproveTeam(selectedTeamForDetails.teamId)}
                    >
                      Approve
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : null
        }
      >
        {selectedTeamForDetails && (
          <div className="space-y-5 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{selectedTeamForDetails.title}</h3>
                <Badge variant={getTeamStatusMeta(selectedTeamForDetails.status).variant} size="sm">
                  {getTeamStatusMeta(selectedTeamForDetails.status).label}
                </Badge>
              </div>
              <div className="text-[11px] text-slate-600">
                {selectedTeamForDetails.domainTag}
                {selectedTeamForDetails.sdgCode ? ` • ${selectedTeamForDetails.sdgCode}` : ""}
              </div>
              {selectedTeamForDetails.abstract && (
                <p className="text-slate-700 leading-relaxed pt-1 border-t border-slate-200/80 whitespace-pre-line">
                  {selectedTeamForDetails.abstract}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <Users className="h-3.5 w-3.5 text-slate-500" />
                <span>Team Roster ({selectedTeamForDetails.memberCount})</span>
              </div>
              {selectedTeamForDetails.members && selectedTeamForDetails.members.length > 0 ? (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {selectedTeamForDetails.members.map((m) => (
                    <div key={m.userId} className="px-3 py-2.5 bg-white flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{m.fullName}</span>
                          {m.isTeamLead && (
                            <Badge variant="success" size="sm">
                              Lead
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">{m.enrollmentNumber}</div>
                      </div>
                      {m.moduleResponsibility && (
                        <span className="text-[11px] text-slate-500 truncate max-w-[140px]">
                          {m.moduleResponsibility}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-slate-500 italic">No active members found.</div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block font-semibold text-slate-900">Faculty Guide Allocation</label>
              {selectedTeamForDetails.preferredGuideName && !selectedTeamForDetails.guideUserId && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                  Student Requested Preferred Guide: <strong>{selectedTeamForDetails.preferredGuideName}</strong>
                </div>
              )}
              <div className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">
                    {selectedTeamForDetails.guideName || "No guide assigned yet"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {selectedTeamForDetails.guideUserId
                      ? "Official faculty mentor allocated to this team"
                      : "Assign a faculty mentor to review and guide this team"}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={selectedTeamForDetails.guideUserId ? "secondary" : "primary"}
                  leftIcon={selectedTeamForDetails.guideUserId ? <UserCog className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                  onClick={() => openGuideModal(selectedTeamForDetails)}
                >
                  {selectedTeamForDetails.guideUserId ? "Change Guide" : "Assign Guide"}
                </Button>
              </div>
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="font-semibold text-slate-900">Approval History &amp; Stage</div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px] text-slate-600">
                <div className="flex items-center justify-between">
                  <span>Current Lifecycle Stage</span>
                  <Badge variant={getTeamStatusMeta(selectedTeamForDetails.status).variant} size="sm">
                    {getTeamStatusMeta(selectedTeamForDetails.status).label}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span>Guide Allocation</span>
                  <span className="font-medium text-slate-800">
                    {selectedTeamForDetails.guideName ? `Allocated (${selectedTeamForDetails.guideName})` : "Pending Allocation"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Assign / Change Faculty Guide Modal */}
      <Modal
        isOpen={Boolean(guideModalTeam)}
        onClose={() => setGuideModalTeam(null)}
        title={guideModalTeam?.guideUserId ? `Change Guide — ${guideModalTeam.teamCode}` : `Assign Guide — ${guideModalTeam?.teamCode ?? ""}`}
        description={guideModalTeam?.title}
        maxWidth="md"
      >
        {guideModalTeam && (
          <form onSubmit={handleSubmitGuideAssignment} className="space-y-4 text-xs">
            {guideModalTeam.guideName && (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                Current Guide: <strong className="text-slate-900">{guideModalTeam.guideName}</strong>
              </div>
            )}

            {guideModalTeam.preferredGuideName && guideModalTeam.preferredGuideUserId && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-between gap-2">
                <span>
                  Student Requested: <strong>{guideModalTeam.preferredGuideName}</strong>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setSelectedGuideId(guideModalTeam.preferredGuideUserId!)}
                >
                  Select Preferred
                </Button>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-800">Select Faculty Mentor *</label>
                <span className="text-[11px] text-slate-500">{faculty.length} department faculty</span>
              </div>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={guideSearch}
                  onChange={(e) => setGuideSearch(e.target.value)}
                  placeholder="Filter faculty by name or designation..."
                  className="w-full h-8 rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                />
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {faculty
                  .filter((f) => {
                    const q = guideSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      f.fullName.toLowerCase().includes(q) ||
                      (f.designation || "").toLowerCase().includes(q)
                    );
                  })
                  .map((f) => {
                    const isCurrent = f.id === guideModalTeam.guideUserId;
                    const isFull = f.currentMentoredTeams >= f.maxMentorTeams && !isCurrent;
                    const isSelected = selectedGuideId === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        disabled={isFull}
                        onClick={() => setSelectedGuideId(f.id)}
                        className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                          isFull
                            ? "bg-slate-50 text-slate-400 cursor-not-allowed"
                            : isSelected
                            ? "bg-brand-primary/5 ring-1 ring-inset ring-brand-primary cursor-pointer"
                            : "bg-white hover:bg-slate-50 cursor-pointer"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span className="truncate">{f.fullName}</span>
                            {isCurrent && (
                              <Badge variant="neutral" size="sm">
                                Current
                              </Badge>
                            )}
                            {f.id === guideModalTeam.preferredGuideUserId && !isCurrent && (
                              <Badge variant="warning" size="sm">
                                Preferred
                              </Badge>
                            )}
                          </div>
                          {f.designation && (
                            <div className="text-[11px] text-slate-500 truncate">{f.designation}</div>
                          )}
                        </div>
                        <Badge variant={isFull ? "danger" : "neutral"} size="sm">
                          {f.currentMentoredTeams}/{f.maxMentorTeams} {isFull ? "Full" : "Teams"}
                        </Badge>
                      </button>
                    );
                  })}
              </div>
            </div>

            <Input
              label={guideModalTeam.guideUserId ? "Reason for Change (Optional)" : "Allocation Note (Optional)"}
              value={guideAssignReason}
              onChange={(e) => setGuideAssignReason(e.target.value)}
              placeholder={
                guideModalTeam.guideUserId
                  ? "e.g., Balancing faculty workload across tracks"
                  : "e.g., Aligned with AI & ML domain expertise"
              }
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button type="button" size="sm" variant="secondary" onClick={() => setGuideModalTeam(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={!selectedGuideId || assigningGuide}
                isLoading={assigningGuide}
              >
                {guideModalTeam.guideUserId ? "Save Guide Change" : "Assign Guide"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Exception Override Drawer */}
      <SlideOverDrawer
        isOpen={Boolean(overrideTeam)}
        onClose={() => setOverrideTeam(null)}
        title={overrideTeam ? `Exception: ${overrideTeam.teamCode}` : "Exception"}
        subtitle="Requires HOD approval"
        footer={
          <div className="flex justify-between w-full">
            <Button variant="ghost" size="sm" onClick={() => setOverrideTeam(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={overrideReason.trim().length < 15 || submittingOverride}
              isLoading={submittingOverride}
              onClick={handleSubmitOverride}
            >
              Submit to HOD
            </Button>
          </div>
        }
      >
        {overrideTeam && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div className="font-bold text-slate-900">{overrideTeam.title}</div>
              <div className="text-slate-500 mt-0.5">Current Guide: {overrideTeam.guideName || "Unassigned"}</div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Override Type</label>
              <select
                value={overrideType}
                onChange={(e) => setOverrideType(e.target.value as ExceptionActionType)}
                className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5"
              >
                <option value="ReassignGuide">Reassign Guide</option>
                <option value="RemoveDroppedMember">Remove Member</option>
                <option value="IndividualReVivaUnlock">Re-Viva Unlock</option>
              </select>
            </div>

            {overrideType === "ReassignGuide" && (
              <div>
                <label className="block font-semibold text-slate-800 mb-1">New Faculty Guide</label>
                <select
                  value={overrideNewGuideId}
                  onChange={(e) => setOverrideNewGuideId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5"
                >
                  <option value="">Select Mentor...</option>
                  {faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.fullName} ({f.currentMentoredTeams}/{f.maxMentorTeams})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Textarea
              label="Justification (min 15 chars) *"
              rows={3}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Explain the reason for this exception..."
            />
          </div>
        )}
      </SlideOverDrawer>

      {/* Add Existing Approved Idea Modal */}
      <Modal
        isOpen={isAddIdeaOpen}
        onClose={() => setIsAddIdeaOpen(false)}
        title="Add Approved Project Idea"
        description="Students can select this idea directly without waiting for approval."
      >
        <form onSubmit={handleAddApprovedIdea} className="space-y-4">
          <Input
            label="Project Title *"
            value={newIdeaTitle}
            onChange={(e) => setNewIdeaTitle(e.target.value)}
            placeholder="e.g., Smart Campus Energy Monitor"
            required
          />
          <Textarea
            label="Problem Statement *"
            rows={3}
            value={newIdeaProblem}
            onChange={(e) => setNewIdeaProblem(e.target.value)}
            placeholder="Describe the problem being solved (min 10 characters)..."
            required
          />
          <Textarea
            label="Proposed Solution *"
            rows={3}
            value={newIdeaSolution}
            onChange={(e) => setNewIdeaSolution(e.target.value)}
            placeholder="Describe the proposed technical approach (min 10 characters)..."
            required
          />
          <SearchableSelect
            label="Domain"
            required
            placeholder="Search and select a domain..."
            options={PREDEFINED_DOMAINS}
            value={newIdeaDomain}
            onChange={setNewIdeaDomain}
          />
          <SdgMultiSelect
            primarySdg={newIdeaPrimarySdg}
            secondarySdgs={newIdeaSecondarySdgs}
            onChange={(primary, secondary) => {
              setNewIdeaPrimarySdg(primary);
              setNewIdeaSecondarySdgs(secondary);
            }}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button size="sm" variant="secondary" type="button" onClick={() => setIsAddIdeaOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" isLoading={savingIdea}>
              Add Approved Idea
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Upload Project Ideas Modal */}
      <Modal
        isOpen={isBulkIdeaOpen}
        onClose={() => setIsBulkIdeaOpen(false)}
        size="xl"
        title="Bulk Upload Project Ideas"
        description="Download the Excel template, fill in your ideas, and upload to review before importing."
        footer={
          <div className="flex items-center justify-between w-full">
            <Button size="sm" variant="ghost" onClick={() => setIsBulkIdeaOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!bulkPreview || bulkPreview.validRows === 0 || bulkPreview.invalidRows > 0 || bulkImporting}
              isLoading={bulkImporting}
              onClick={handleConfirmBulkImport}
            >
              {bulkPreview && bulkPreview.validRows > 0
                ? `Import ${bulkPreview.validRows} Idea${bulkPreview.validRows === 1 ? "" : "s"}`
                : "Import Ideas"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 bg-slate-50">
            <div>
              <div className="font-semibold text-slate-900">1. Download &amp; Fill Excel Template</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Columns: Project Title, Problem Statement, Proposed Solution, Domain, SDG Goals (Optional — enter SDG numbers like &ldquo;4, 9, 11&rdquo;; first is Primary, max 3)
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={handleDownloadIdeasTemplate}
            >
              Download Excel Template
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border border-dashed border-slate-300 bg-white">
            <div>
              <div className="font-semibold text-slate-900">2. Upload Completed Excel (.xlsx)</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                All rows are validated for completeness and duplicates before import.
              </div>
            </div>
            <div>
              <input
                ref={ideaExcelInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={handleIdeaExcelSelected}
              />
              <Button
                size="sm"
                variant="primary"
                isLoading={bulkPreviewLoading}
                leftIcon={<UploadCloud className="h-3.5 w-3.5" />}
                onClick={() => ideaExcelInputRef.current?.click()}
              >
                Select .xlsx File
              </Button>
            </div>
          </div>

          {bulkError && (
            <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800">
              {bulkError}
            </div>
          )}

          {bulkPreview && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  Preview ({bulkPreview.totalRows} row{bulkPreview.totalRows === 1 ? "" : "s"})
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant="success" size="sm">{bulkPreview.validRows} Valid</Badge>
                  {bulkPreview.invalidRows > 0 && (
                    <Badge variant="danger" size="sm">{bulkPreview.invalidRows} Invalid</Badge>
                  )}
                </div>
              </div>

              {bulkPreview.invalidRows > 0 && (
                <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-[11px]">
                  Fix the highlighted errors in your Excel file and re-upload before importing.
                </div>
              )}

              <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Row</th>
                      <th className="py-2 px-3 font-semibold">Project Title</th>
                      <th className="py-2 px-3 font-semibold">Domain</th>
                      <th className="py-2 px-3 font-semibold">SDG Goals</th>
                      <th className="py-2 px-3 font-semibold">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {bulkPreview.rows.map((r) => (
                      <tr key={r.rowNumber} className={r.isValid ? "" : "bg-rose-50/60"}>
                        <td className="py-2 px-3 font-mono text-slate-500">{r.rowNumber}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{r.title || "—"}</td>
                        <td className="py-2 px-3 text-slate-600">{r.domainTag || "—"}</td>
                        <td className="py-2 px-3 text-slate-500 text-[11px]">
                          {r.sdgCode
                            ? [r.sdgCode, ...r.secondarySdgCodes].map((c) => formatSdgLabel(c)).join(", ")
                            : "—"}
                        </td>
                        <td className="py-2 px-3">
                          {r.isValid ? (
                            <Badge variant="success" size="sm">Valid</Badge>
                          ) : (
                            <span className="text-[11px] text-rose-700 font-medium">
                              {r.errors.join(" ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Request Idea Revision Modal */}
      <Modal
        isOpen={Boolean(revisionIdea)}
        onClose={() => setRevisionIdea(null)}
        title="Request Idea Revision"
        description={revisionIdea ? `Provide feedback for "${revisionIdea.title}".` : undefined}
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button size="sm" variant="ghost" onClick={() => setRevisionIdea(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={revisionRemarks.trim().length < 5}
              onClick={handleRequestIdeaRevision}
            >
              Send Feedback
            </Button>
          </div>
        }
      >
        <Textarea
          label="Revision Remarks *"
          rows={3}
          value={revisionRemarks}
          onChange={(e) => setRevisionRemarks(e.target.value)}
          placeholder="Explain what needs to be refined before approval (min 5 characters)..."
        />
      </Modal>
    </div>
  );
};
