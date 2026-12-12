"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  FolderGit2,
  AlertCircle,
  Clock,
  Compass,
  Users,
  ArrowRight,
  Calendar,
} from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { PageErrorState, PageLoadingState } from "@/design-system/patterns/PageStates";
import { Badge } from "@/design-system/components/Badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/design-system/components/Card";
import { Button } from "@/design-system/components/Button";
import { showToast } from "@/lib/toast";
import { hodApi, HodDashboardDto, HodProjectDto, CollegeTrackDto } from "@/lib/api";
import { HodMetricCard } from "../components/HodMetricCard";

export const HodOverviewView: React.FC = () => {
  const router = useRouter();

  useDashboardHeader({
    title: "Overview",
  });

  const [dashboard, setDashboard] = useState<HodDashboardDto | null>(null);
  const [projects, setProjects] = useState<HodProjectDto[]>([]);
  const [tracks, setTracks] = useState<CollegeTrackDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cutoffDate, setCutoffDate] = useState("");
  const [savingCutoff, setSavingCutoff] = useState(false);
  const [cutoffError, setCutoffError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [dashRes, projRes, tracksRes] = await Promise.allSettled([
        hodApi.getDashboard(),
        hodApi.getProjects(),
        hodApi.getTracks(),
      ]);

      if (dashRes.status === "fulfilled" && dashRes.value) {
        setDashboard(dashRes.value);
        setCutoffDate(
          dashRes.value.evaluationCutoffDateUtc
            ? new Date(dashRes.value.evaluationCutoffDateUtc).toISOString().slice(0, 10)
            : ""
        );
      } else if (dashRes.status === "rejected") {
        throw dashRes.reason;
      }
      if (projRes.status === "fulfilled" && projRes.value) {
        setProjects(projRes.value);
      }
      if (tracksRes.status === "fulfilled" && tracksRes.value) {
        setTracks(tracksRes.value);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load department overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      hodApi.getDashboard(),
      hodApi.getProjects(),
      hodApi.getTracks(),
    ])
      .then(([dashRes, projRes, tracksRes]) => {
        if (!active) return;
        if (dashRes.status === "fulfilled" && dashRes.value) {
          setDashboard(dashRes.value);
          setCutoffDate(
            dashRes.value.evaluationCutoffDateUtc
              ? new Date(dashRes.value.evaluationCutoffDateUtc).toISOString().slice(0, 10)
              : ""
          );
        } else if (dashRes.status === "rejected") {
          setError(
            dashRes.reason instanceof Error
              ? dashRes.reason.message
              : "Failed to load department overview."
          );
        }
        if (projRes.status === "fulfilled" && projRes.value) {
          setProjects(projRes.value);
        }
        if (tracksRes.status === "fulfilled" && tracksRes.value) {
          setTracks(tracksRes.value);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
        name: "Active Build",
        sub: "In progress",
        statusKey: "ActiveBuild",
        count: projects.filter((p) => p.status === "ActiveBuild" || p.status === "AtRisk").length,
      },
      {
        name: "Viva & Completed",
        sub: "Finalized",
        statusKey: "Completed",
        count: projects.filter((p) => p.status === "ReadyForViva" || p.status === "Completed").length,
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

  if (loading && !dashboard) {
    return <PageLoadingState message="Loading department overview..." />;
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

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <HodMetricCard
          label="Active Projects"
          value={dashboard?.activeBuildTeams ?? projects.filter((p) => p.status === "ActiveBuild").length}
          subtitle={`Of ${dashboard?.totalTeams ?? projects.length} total teams`}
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
          label="At-Risk Projects"
          value={dashboard?.atRiskTeams ?? projects.filter((p) => p.status === "AtRisk" || p.missedLogStreak >= 2).length}
          subtitle="Missed logs ≥ 2 weeks"
          icon={Clock}
          variant={(dashboard?.atRiskTeams ?? 0) > 0 ? "rose" : "neutral"}
          onClick={() => router.push("/hod/projects?onlyAtRisk=true")}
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

      {/* Clean 4-Stage Project Status Summary */}
      <Card className="border-slate-200/80 bg-white">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-sm font-semibold text-slate-900">Project Status</CardTitle>
          <span className="text-xs text-slate-500">{projects.length} total teams</span>
        </CardHeader>
        <CardContent className="p-0 border-t border-slate-100">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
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

      {/* Compact Evaluation Cutoff Bar */}
      <Card className="border-slate-200/80 bg-white">
        <CardContent className="p-4">
          {cutoffError && (
            <div className="mb-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {cutoffError}
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
              <div>
                <span className="font-semibold text-slate-900">Evaluation Cutoff Date</span>
                <span className="text-slate-500 ml-2">
                  {dashboard?.evaluationCutoffDateUtc
                    ? `Active: ${new Date(dashboard.evaluationCutoffDateUtc).toISOString().slice(0, 10)}`
                    : "Not set"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="hod-eval-cutoff-date"
                type="date"
                value={cutoffDate}
                onChange={(e) => setCutoffDate(e.target.value)}
                className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-emerald-600"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={savingCutoff || !cutoffDate}
                onClick={async () => {
                  setCutoffError(null);
                  setSavingCutoff(true);
                  try {
                    const updated = await hodApi.updateEvaluationCutoff(`${cutoffDate}T23:59:59Z`);
                    setDashboard(updated);
                    showToast("Department evaluation cutoff updated.", "success");
                  } catch (err: unknown) {
                    setCutoffError(err instanceof Error ? err.message : "Failed to update evaluation cutoff.");
                  } finally {
                    setSavingCutoff(false);
                  }
                }}
              >
                {savingCutoff ? "Saving..." : "Save"}
              </Button>
              {dashboard?.evaluationCutoffDateUtc && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={savingCutoff}
                  onClick={async () => {
                    setCutoffError(null);
                    setSavingCutoff(true);
                    try {
                      const updated = await hodApi.updateEvaluationCutoff(null);
                      setDashboard(updated);
                      setCutoffDate("");
                      showToast("Department evaluation cutoff cleared.", "success");
                    } catch (err: unknown) {
                      setCutoffError(err instanceof Error ? err.message : "Failed to clear evaluation cutoff.");
                    } finally {
                      setSavingCutoff(false);
                    }
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
