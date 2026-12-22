"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FolderGit2,
  AlertCircle,
  Clock,
  Compass,
  Users,
  ArrowRight,
} from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { PageErrorState } from "@/design-system/patterns/PageStates";
import { HodOverviewSkeleton } from "@/design-system/components/Skeleton";
import { Badge } from "@/design-system/components/Badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/design-system/components/Card";
import { Button } from "@/design-system/components/Button";
import { hodApi } from "@/lib/api";
import { HodMetricCard } from "../components/HodMetricCard";

export const HodOverviewView: React.FC = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedPipelineStageId, setSelectedPipelineStageId] = useState<string | null>(null);
  const [hoveredStatusLabel, setHoveredStatusLabel] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string>("ALL");

  useDashboardHeader({
    title: "Overview",
  });

  const overviewQuery = useQuery({
    queryKey: ["hod", "overview"],
    staleTime: 15_000,
    queryFn: async () => {
      const [dashRes, tracksRes, projRes, facRes] = await Promise.allSettled([
        hodApi.getDashboard(),
        hodApi.getTracks(),
        hodApi.getProjects(),
        hodApi.getFaculty(),
      ]);
      if (dashRes.status === "rejected") {
        throw dashRes.reason;
      }
      const tracksList = tracksRes.status === "fulfilled" && tracksRes.value ? tracksRes.value : [];

      return {
        dashboard: dashRes.status === "fulfilled" ? dashRes.value : null,
        tracks: tracksList,
        projects: projRes.status === "fulfilled" && projRes.value ? projRes.value : [],
        faculty: facRes.status === "fulfilled" && facRes.value ? facRes.value : [],
      };
    },
  });

  const dashboard = overviewQuery.data?.dashboard ?? null;
  const allProjects = overviewQuery.data?.projects ?? [];
  const tracks = overviewQuery.data?.tracks ?? [];
  const faculty = overviewQuery.data?.faculty ?? [];

  const firstOpenTrack = useMemo(
    () =>
      tracks.find((t) => (t.status ?? (t.isActive ? "Open" : "Closed")) === "Open") ??
      tracks[0] ??
      null,
    [tracks]
  );

  const selectedTrack = useMemo(
    () =>
      selectedTrackId === "ALL"
        ? null
        : tracks.find((t) => t.id === selectedTrackId) ?? null,
    [tracks, selectedTrackId]
  );

  const primaryTrack = selectedTrack ?? firstOpenTrack;

  const evalAnalytics = null as {
    totalParticipatingTeams: number;
    stageSummaries: Array<{ stageConfigId: string; orderIndex: number; stageTitle: string; completedTeamsCount: number; unlockedTeamsCount: number }>;
    matrix: Array<{ teamId: string; teamName?: string; teamCode: string; projectTitle: string; guideName?: string; stages: Array<{ stageConfigId: string; status: string; isUnlocked: boolean; finalMarks: number; maxMarks: number }> }>;
  } | null;

  const projects = useMemo(() => {
    if (!selectedTrack) return allProjects;
    return allProjects.filter((p) => p.academicTrackId === selectedTrack.id);
  }, [allProjects, selectedTrack]);
  const loading = overviewQuery.isLoading;
  const error = overviewQuery.error
    ? overviewQuery.error instanceof Error
      ? overviewQuery.error.message
      : "Failed to load department overview."
    : null;

  const loadData = () => {
    void queryClient.invalidateQueries({ queryKey: ["hod", "overview"] });
  };

  // Total pending decisions count
  const totalPendingDecisions = useMemo(() => {
    if (!dashboard) return 0;
    return (
      (dashboard.pendingProposals || 0) +
      (dashboard.pendingGradeUnlocks || 0) +
      (dashboard.pendingExceptions || 0)
    );
  }, [dashboard]);

  // Clean 4-stage V1 lifecycle summary
  const lifecycleStages = useMemo(() => {
    const total = projects.length;
    const stages = [
      {
        name: "Team Formation",
        sub: "Drafting & inviting",
        statusKey: "Draft",
        count: projects.filter((p) => p.status === "Draft").length,
      },
      {
        name: "Pending Approval",
        sub: "Awaiting sign-off",
        statusKey: "PendingCoordinator",
        count: projects.filter(
          (p) =>
            p.status === "PendingGuide" ||
            p.status === "PendingCoordinator" ||
            p.status === "PendingHOD"
        ).length,
      },
      {
        name: "Approved Teams",
        sub: "Team formation complete",
        statusKey: "ActiveBuild",
        count: projects.filter(
          (p) => p.status === "ActiveBuild" || p.status === "ReadyForViva" || p.status === "Completed"
        ).length,
      },
    ];

    return stages.map((s) => ({
      ...s,
      pct: total > 0 ? Math.round((s.count / total) * 100) : 0,
    }));
  }, [projects]);

  const openTracksCount = useMemo(
    () => tracks.filter((t) => (t.status ?? (t.isActive ? "Open" : "Closed")) === "Open").length,
    [tracks]
  );

  // Donut Chart Data: Team Status Distribution
  const statusChartSegments = useMemo(() => {
    const counts = [
      {
        label: "Active Build",
        filterKey: "ActiveBuild",
        count: projects.filter((p) => p.status === "ActiveBuild").length,
        color: "#047857",
      },
      {
        label: "Draft / Formation",
        filterKey: "Draft",
        count: projects.filter((p) => p.status === "Draft").length,
        color: "#64748B",
      },
      {
        label: "Pending Approval",
        filterKey: "PendingCoordinator",
        count: projects.filter(
          (p) =>
            p.status === "PendingGuide" ||
            p.status === "PendingCoordinator" ||
            p.status === "PendingHOD"
        ).length,
        color: "#D97706",
      },
      {
        label: "Ready / Completed",
        filterKey: "Completed",
        count: projects.filter((p) => p.status === "ReadyForViva" || p.status === "Completed").length,
        color: "#0284C7",
      },
      {
        label: "At Risk",
        filterKey: "AtRisk",
        count: projects.filter((p) => p.status === "AtRisk").length,
        color: "#E11D48",
      },
    ];
    const total = projects.length;
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return {
      total,
      radius,
      circumference,
      segments: counts.map((item) => {
        const fraction = total > 0 ? item.count / total : 0;
        const length = fraction * circumference;
        const seg = {
          ...item,
          pct: total > 0 ? Math.round(fraction * 100) : 0,
          dashArray: `${length} ${circumference}`,
          dashOffset: -offset,
        };
        offset += length;
        return seg;
      }),
    };
  }, [projects]);

  // Horizontal Bar Chart Data: Faculty Guide Workload
  const guideWorkload = useMemo(() => {
    const countsByGuide = new Map<string, number>();
    for (const p of projects) {
      if (p.guideUserId) {
        countsByGuide.set(p.guideUserId, (countsByGuide.get(p.guideUserId) ?? 0) + 1);
      }
    }
    const rows = faculty.map((f) => {
      const count = countsByGuide.get(f.facultyId) ?? f.currentMentoredTeams ?? 0;
      const cap = f.maxMentorTeams > 0 ? f.maxMentorTeams : Math.max(4, count);
      return {
        id: f.facultyId,
        name: f.fullName,
        isCoordinator: f.isProjectCoordinator,
        count,
        cap,
        pct: cap > 0 ? Math.min(100, Math.round((count / cap) * 100)) : 0,
      };
    });
    rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const assignedMentors = rows.filter((r) => r.count > 0).length;
    const totalAssignedTeams = rows.reduce((acc, r) => acc + r.count, 0);
    return { rows, assignedMentors, totalAssignedTeams };
  }, [faculty, projects]);

  // Stacked Horizontal Bar Data: Evaluation Stage Progress
  const stageProgressRows = useMemo(() => {
    if (!evalAnalytics || !evalAnalytics.stageSummaries || evalAnalytics.stageSummaries.length === 0) return [];
    const totalTeams = Math.max(1, evalAnalytics.totalParticipatingTeams || evalAnalytics.matrix.length);
    return evalAnalytics.stageSummaries.map((sc) => {
      const completed = sc.completedTeamsCount;
      const active = Math.max(0, sc.unlockedTeamsCount - sc.completedTeamsCount);
      const locked = Math.max(0, totalTeams - sc.unlockedTeamsCount);
      return {
        stageConfigId: sc.stageConfigId,
        orderIndex: sc.orderIndex,
        title: sc.stageTitle,
        completed,
        active,
        locked,
        totalTeams,
        completedPct: Math.round((completed / totalTeams) * 100),
        activePct: Math.round((active / totalTeams) * 100),
        lockedPct: Math.round((locked / totalTeams) * 100),
      };
    });
  }, [evalAnalytics]);

  if (loading && !dashboard) {
    return <HodOverviewSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          dashboard?.departmentName
            ? `Department of ${dashboard.departmentName}`
            : "Department Overview"
        }
        badge={
          <Badge variant="neutral" size="sm">
            {dashboard?.departmentCode || "CSE"}
          </Badge>
        }
        description={`${dashboard?.totalStudentsEnrolled || 0} Students • ${dashboard?.availableMentors || 0} Faculty Mentors`}
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => router.push("/hod/projects/tracks")}
            >
              Project Tracks
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => router.push("/hod/approvals")}
            >
              Review Approvals{totalPendingDecisions > 0 ? ` (${totalPendingDecisions})` : ""}
            </Button>
          </>
        }
      />

      <PageErrorState error={error} onRetry={() => void loadData()} />

      {/* Project Window / Semester Filter Bar */}
      {tracks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Window:
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedTrackId("ALL");
              setSelectedPipelineStageId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
              selectedTrackId === "ALL"
                ? "bg-[#047857] text-white shadow-2xs"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            All Windows
            <span
              className={`rounded-full px-1.5 py-0 text-[10px] ${
                selectedTrackId === "ALL" ? "bg-emerald-700 text-emerald-50" : "bg-white text-slate-600"
              }`}
            >
              {allProjects.length}
            </span>
          </button>

          {tracks.map((t) => {
            const isOpen = (t.status ?? (t.isActive ? "Open" : "Closed")) === "Open";
            const active = selectedTrackId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTrackId(t.id);
                  setSelectedPipelineStageId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-[#047857] text-white shadow-2xs"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-white"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    active ? "bg-emerald-200" : isOpen ? "bg-[#047857]" : "bg-slate-400"
                  }`}
                />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <HodMetricCard
          label="Active Projects"
          value={
            selectedTrack
              ? projects.filter((p) => p.status === "ActiveBuild").length
              : dashboard?.activeBuildTeams ?? projects.filter((p) => p.status === "ActiveBuild").length
          }
          subtitle={`Of ${selectedTrack ? projects.length : dashboard?.totalTeams ?? projects.length} total teams`}
          icon={FolderGit2}
          variant="emerald"
          onClick={() => router.push("/hod/projects?status=ActiveBuild")}
        />

        <HodMetricCard
          label="Pending Approvals"
          value={totalPendingDecisions}
          subtitle={totalPendingDecisions > 0 ? "Needs your review" : "All caught up"}
          icon={AlertCircle}
          variant={totalPendingDecisions > 0 ? "amber" : "neutral"}
          onClick={() => router.push("/hod/approvals")}
        />

        <HodMetricCard
          label="Open Project Windows"
          value={openTracksCount}
          subtitle={openTracksCount > 0 ? "Accepting student teams" : "No open window"}
          icon={Compass}
          variant={openTracksCount > 0 ? "emerald" : "amber"}
          onClick={() => router.push("/hod/projects/tracks")}
        />

        <HodMetricCard
          label="Teams Without Guide"
          value={
            selectedTrack
              ? projects.filter((p) => !p.guideUserId && p.status !== "Draft").length
              : dashboard?.projectsWithoutGuide ?? projects.filter((p) => !p.guideUserId && p.status !== "Draft").length
          }
          subtitle="Awaiting guide assignment"
          icon={Clock}
          variant={
            (selectedTrack
              ? projects.filter((p) => !p.guideUserId && p.status !== "Draft").length
              : dashboard?.projectsWithoutGuide ?? 0) > 0
              ? "amber"
              : "neutral"
          }
          onClick={() => router.push("/hod/projects?onlyWithoutGuide=true")}
        />
      </div>

      {/* Actionable Alerts (only shown when action is actually needed) */}
      {(openTracksCount === 0 || totalPendingDecisions > 0 || (dashboard?.projectsWithoutGuide ?? 0) > 0) && (
        <div className="space-y-2.5">
          {openTracksCount === 0 && (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-amber-950">No project window is currently open</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Start a project window so eligible students can select an idea and form teams.
                </p>
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={() => router.push("/hod/projects/start-window")}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                className="shrink-0"
              >
                Start Project Window
              </Button>
            </div>
          )}

          {totalPendingDecisions > 0 && (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
                <span className="font-semibold text-amber-950">
                  {totalPendingDecisions} item{totalPendingDecisions === 1 ? "" : "s"} awaiting your approval
                </span>
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={() => router.push("/hod/approvals")}
                className="shrink-0"
              >
                Review Queue
              </Button>
            </div>
          )}

          {(dashboard?.projectsWithoutGuide ?? 0) > 0 && (
            <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <Users className="h-4 w-4 text-rose-700 shrink-0" />
                <span className="font-semibold text-rose-950">
                  {dashboard?.projectsWithoutGuide} team{dashboard?.projectsWithoutGuide === 1 ? "" : "s"} without an assigned faculty guide
                </span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => router.push("/hod/projects?onlyWithoutGuide=true")}
                className="shrink-0"
              >
                Assign Guides
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Clean 3-Stage Project Formation Summary */}
      <Card className="border-slate-200/80 bg-white">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-sm font-semibold text-slate-900">Team Formation &amp; Approval Pipeline</CardTitle>
          <span className="text-xs text-slate-500">{projects.length} total teams</span>
        </CardHeader>
        <CardContent className="p-0 border-t border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            {lifecycleStages.map((stage) => (
              <button
                key={stage.name}
                type="button"
                onClick={() => router.push(`/hod/projects?status=${stage.statusKey}`)}
                className="p-4 text-left hover:bg-slate-50/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary"
              >
                <div className="text-xs font-medium text-slate-500">{stage.name}</div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold font-heading text-slate-900 tabular-nums">
                    {stage.count}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{stage.pct}%</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">{stage.sub}</div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Analytics Charts Grid: Donut + Guide Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Interactive Team Status Distribution (Donut Ring) */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between text-left pb-3 border-b border-slate-100">
            <div>
              <CardTitle className="text-sm font-bold text-slate-900">Team Status Distribution</CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">Hover or click any status to filter teams</p>
            </div>
            <Badge variant="neutral" size="sm">{statusChartSegments.total} Teams</Badge>
          </CardHeader>
          <CardContent className="p-5">
            {statusChartSegments.total === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No project teams recorded yet.
              </div>
            ) : (() => {
              const hovered = hoveredStatusLabel
                ? statusChartSegments.segments.find((s) => s.label === hoveredStatusLabel) ?? null
                : null;
              return (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative h-40 w-40 shrink-0">
                    <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r={statusChartSegments.radius}
                        fill="none"
                        stroke="#E2E8F0"
                        strokeWidth="18"
                      />
                      {statusChartSegments.segments.map((seg) =>
                        seg.count > 0 ? (
                          <circle
                            key={seg.label}
                            cx="70"
                            cy="70"
                            r={statusChartSegments.radius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={hoveredStatusLabel === seg.label ? 22 : 18}
                            strokeDasharray={seg.dashArray}
                            strokeDashoffset={seg.dashOffset}
                            opacity={!hoveredStatusLabel || hoveredStatusLabel === seg.label ? 1 : 0.3}
                            onMouseEnter={() => setHoveredStatusLabel(seg.label)}
                            onMouseLeave={() => setHoveredStatusLabel(null)}
                            onClick={() => router.push(`/hod/projects?status=${seg.filterKey}`)}
                            className="cursor-pointer transition-all duration-300"
                          >
                            <title>{`${seg.label}: ${seg.count} (${seg.pct}%)`}</title>
                          </circle>
                        ) : null
                      )}
                    </svg>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                      <span
                        className="text-2xl font-bold tabular-nums leading-none"
                        style={{ color: hovered ? hovered.color : "#0F172A" }}
                      >
                        {hovered ? hovered.count : statusChartSegments.total}
                      </span>
                      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 line-clamp-1">
                        {hovered ? `${hovered.pct}%` : "Total Teams"}
                      </span>
                      {hovered && (
                        <span className="mt-0.5 text-[9px] font-medium text-slate-500 line-clamp-1">
                          {hovered.label}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-1.5 text-xs">
                    {statusChartSegments.segments.map((seg) => {
                      const isHovered = hoveredStatusLabel === seg.label;
                      return (
                        <button
                          key={seg.label}
                          type="button"
                          onMouseEnter={() => setHoveredStatusLabel(seg.label)}
                          onMouseLeave={() => setHoveredStatusLabel(null)}
                          onClick={() => router.push(`/hod/projects?status=${seg.filterKey}`)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                            isHovered ? "bg-slate-100 ring-1 ring-slate-200" : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: seg.color }}
                            />
                            <span className="truncate font-semibold text-slate-700">{seg.label}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="font-bold text-slate-900">{seg.count}</span>
                            <span className="w-10 rounded-full bg-slate-100 py-0.5 text-center text-[10px] font-semibold text-slate-600">
                              {seg.pct}%
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </CardContent>
        </Card>

        {/* Chart 2: Capacity-Aware Faculty Guide Workload */}
        <Card className="border-slate-200 bg-white shadow-xs flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between text-left pb-3 border-b border-slate-100">
            <div>
              <CardTitle className="text-sm font-bold text-slate-900">Faculty Guide Workload</CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {guideWorkload.assignedMentors} of {guideWorkload.rows.length} mentors assigned • {guideWorkload.totalAssignedTeams} teams
              </p>
            </div>
            <Badge variant="neutral" size="sm">{guideWorkload.rows.length} Mentors</Badge>
          </CardHeader>
          <CardContent className="p-5 flex-1 flex flex-col justify-between gap-3">
            {guideWorkload.rows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No faculty mentors found in this department.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {guideWorkload.rows.map((row) => {
                  const initials = row.name
                    .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.)\s+/i, "")
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || "")
                    .join("");
                  const statusTag =
                    row.pct >= 85
                      ? { label: "Near Cap", cls: "bg-amber-50 text-amber-700 border-amber-200" }
                      : row.count > 0
                        ? { label: "Active", cls: "bg-emerald-50 text-[#047857] border-emerald-200" }
                        : { label: "Available", cls: "bg-slate-100 text-slate-600 border-slate-200" };
                  return (
                    <div
                      key={row.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                              row.count > 0 ? "bg-[#047857] text-white" : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {initials || "FM"}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900 truncate">{row.name}</span>
                              {row.isCoordinator && (
                                <span className="rounded bg-indigo-50 px-1.5 py-0 text-[9px] font-semibold text-indigo-700 border border-indigo-200">
                                  Coord
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${statusTag.cls}`}>
                            {statusTag.label}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums w-12 text-right">
                            {row.count} / {row.cap}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200/70 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            row.pct >= 85 ? "bg-amber-500" : row.count > 0 ? "bg-[#047857]" : "bg-transparent"
                          }`}
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Chart 3: Interactive Evaluation Stage Pipeline */}
      {primaryTrack && stageProgressRows.length > 0 && (() => {
        const activeStageId =
          selectedPipelineStageId && stageProgressRows.some((s) => s.stageConfigId === selectedPipelineStageId)
            ? selectedPipelineStageId
            : stageProgressRows[0].stageConfigId;
        const activeStage = stageProgressRows.find((s) => s.stageConfigId === activeStageId)!;
        const stageTeams = (evalAnalytics?.matrix ?? []).map((row) => {
          const st = row.stages.find((s) => s.stageConfigId === activeStageId);
          return {
            teamId: row.teamId,
            teamName: row.teamName || row.teamCode,
            teamCode: row.teamCode,
            projectTitle: row.projectTitle,
            guideName: row.guideName,
            status: st?.status || "Locked",
            isUnlocked: Boolean(st?.isUnlocked),
            earnedMarks: st?.finalMarks ?? 0,
            maxMarks: st?.maxMarks ?? 0,
          };
        });

        return (
          <Card className="border-slate-200 bg-white shadow-xs overflow-hidden">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 text-left pb-4 border-b border-slate-100">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-sm font-bold text-slate-900">
                    Evaluation Stage Progress
                  </CardTitle>
                  <Badge variant="info" size="sm">{primaryTrack.name}</Badge>
                </div>
                <p className="text-[11px] text-slate-500">
                  Click any stage below to see which teams are completed, in progress, or locked.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => router.push(`/hod/projects/tracks/${primaryTrack.id}`)}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                className="shrink-0"
              >
                Open Window
              </Button>
            </CardHeader>

            <CardContent className="p-5 space-y-5">
              {/* Interactive Stage Pipeline Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {stageProgressRows.map((row) => {
                  const isSelected = row.stageConfigId === activeStageId;
                  const statusColor =
                    row.completed === row.totalTeams && row.totalTeams > 0
                      ? "bg-[#047857] text-white"
                      : row.active > 0
                        ? "bg-sky-600 text-white"
                        : "bg-slate-200 text-slate-700";

                  return (
                    <button
                      key={row.stageConfigId}
                      type="button"
                      onClick={() => setSelectedPipelineStageId(row.stageConfigId)}
                      className={`text-left rounded-xl border p-3.5 transition cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? "border-[#047857] bg-emerald-50/45 ring-1 ring-emerald-200 shadow-xs"
                          : "border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${statusColor}`}
                        >
                          {row.orderIndex}
                        </span>
                        <span className="text-[11px] font-bold tabular-nums text-slate-700">
                          {row.completedPct}% Done
                        </span>
                      </div>

                      <div className="text-xs font-bold text-slate-900 leading-snug line-clamp-2 min-h-[2rem]">
                        {row.title}
                      </div>

                      <div className="space-y-2">
                        {/* Mini Stacked Bar */}
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                          {row.completed > 0 && (
                            <div className="h-full bg-[#047857]" style={{ width: `${row.completedPct}%` }} />
                          )}
                          {row.active > 0 && (
                            <div className="h-full bg-sky-600" style={{ width: `${row.activePct}%` }} />
                          )}
                          {row.locked > 0 && (
                            <div className="h-full bg-slate-300" style={{ width: `${row.lockedPct}%` }} />
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums">
                          <span className="text-[#047857]">{row.completed} Done</span>
                          <span className="text-sky-700">{row.active} Active</span>
                          <span className="text-slate-500">{row.locked} Locked</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Stage Team-by-Team Breakdown */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900">
                    Stage {activeStage.orderIndex}: {activeStage.title} — Team Status ({stageTeams.length})
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#047857]" /> Completed
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-sky-600" /> Active
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-slate-300" /> Locked
                    </span>
                  </div>
                </div>

                {stageTeams.length === 0 ? (
                  <p className="text-xs text-slate-500">No teams enrolled in this window yet.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {stageTeams.map((t) => {
                      const isDone = t.status === "Completed" || t.status === "Evaluated";
                      const isLocked = t.status === "Locked" || !t.isUnlocked;
                      const readableStatus = t.status.replace(/([a-z])([A-Z])/g, "$1 $2");
                      return (
                        <div
                          key={t.teamId}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 truncate">{t.teamName}</span>
                              <span className="font-mono text-[10px] text-slate-500">{t.teamCode}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 truncate">
                              {t.projectTitle}
                              {t.guideName ? ` • Guide: ${t.guideName}` : ""}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                isDone
                                  ? "bg-emerald-50 text-[#047857] border border-emerald-200"
                                  : isLocked
                                    ? "bg-slate-100 text-slate-600 border border-slate-200"
                                    : "bg-sky-50 text-sky-700 border border-sky-200"
                              }`}
                            >
                              {readableStatus}
                            </span>
                            <span className="text-[11px] font-bold tabular-nums text-slate-700">
                              {t.earnedMarks} / {t.maxMarks} marks
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })()}
    </div>
  );
};
