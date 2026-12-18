"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useProjectHubStore } from "@/mocks/ProjectHubStore";
import { facultyApi } from "@/lib/api/facultyApi";
import {
  ActionQueueItemDto,
} from "@/lib/api/types";
import { showToast } from "@/lib/toast";
import { ActionQueueTable } from "../components/ActionQueueTable";
import { WeeklyLogInspectionDrawer } from "../components/WeeklyLogInspectionDrawer";
import { ProposalReviewDrawer } from "../components/ProposalReviewDrawer";
import {
  ProposalDecisionModal,
  ProposalDecisionType,
} from "../components/ProposalDecisionModal";
import { MentoredTeamCard } from "../components/MentoredTeamCard";
import { Card, CardHeader, CardTitle, CardContent } from "@/design-system/components/Card";
import { Button } from "@/design-system/components/Button";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { PageErrorState } from "@/design-system/patterns/PageStates";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import {
  Users,
  Calendar,
  FileText,
  ArrowRight,
  TrendingUp,
  CheckCircle2,
  Zap,
  ClipboardCheck,
  ShieldCheck,
  ExternalLink,
  ChevronRight,
  FolderOpen,
  Target,
} from "lucide-react";

export const FacultyDashboardView: React.FC = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { currentPersona } = useProjectHubStore();

  // Drawers and modals
  const [inspectingLog, setInspectingLog] = useState<ActionQueueItemDto | null>(null);
  const [inspectingProposal, setInspectingProposal] = useState<ActionQueueItemDto | null>(null);

  const [decisionModal, setDecisionModal] = useState<{
    isOpen: boolean;
    type: ProposalDecisionType;
    teamId: string;
    teamCode: string;
  }>({
    isOpen: false,
    type: "endorse",
    teamId: "",
    teamCode: "",
  });

  const dashboardQuery = useQuery({
    queryKey: ["faculty", "dashboard-all"],
    queryFn: async () => {
      const [queueRes, teamsRes, defenseRes] = await Promise.allSettled([
        facultyApi.getActionQueue(),
        facultyApi.getMentoredTeams(),
        facultyApi.getAssignedDefenseTeams(),
      ]);

      if (queueRes.status === "rejected") {
        throw queueRes.reason;
      }

      return {
        actionQueue: queueRes.value,
        mentoredTeams: teamsRes.status === "fulfilled" ? teamsRes.value : [],
        defenseTeams: defenseRes.status === "fulfilled" ? defenseRes.value : [],
      };
    },
  });

  const actionQueue = dashboardQuery.data?.actionQueue ?? null;
  const mentoredTeams = dashboardQuery.data?.mentoredTeams ?? [];
  const defenseTeams = dashboardQuery.data?.defenseTeams ?? [];
  const isLoading = dashboardQuery.isLoading;
  const error = dashboardQuery.error
    ? dashboardQuery.error instanceof Error
      ? dashboardQuery.error.message
      : "Failed to load faculty dashboard data."
    : null;

  const loadDashboardData = async () => {
    await queryClient.invalidateQueries({ queryKey: ["faculty", "dashboard-all"] });
  };

  const handleVerifyLog = async (
    logId: string,
    decision: "Approved" | "NeedsRevision",
    remarks?: string
  ) => {
    await facultyApi.verifyLog(logId, {
      decision,
      isApproved: decision === "Approved",
      remarks,
    });
    showToast(
      decision === "Approved"
        ? "Weekly progress log verified & signed."
        : "Revision request dispatched to student.",
      "success"
    );
    await loadDashboardData();
  };

  const handleOpenDecision = (teamId: string, type: ProposalDecisionType) => {
    const target = actionQueue?.items.find((i) => i.projectTeamId === teamId);
    setDecisionModal({
      isOpen: true,
      type,
      teamId,
      teamCode: target?.teamCode || "Team",
    });
  };

  const handleConfirmDecision = async (
    teamId: string,
    decision: ProposalDecisionType,
    remarks?: string
  ) => {
    if (decision === "endorse") {
      await facultyApi.endorseProposal(teamId);
      showToast("Proposal endorsed & forwarded to Department Coordinator.", "success");
    } else if (decision === "return") {
      await facultyApi.returnProposal(teamId, { remarks: remarks! });
      showToast("Proposal returned to student team for revision.", "success");
    } else if (decision === "reject") {
      await facultyApi.rejectProposal(teamId, { remarks: remarks! });
      showToast("Proposal rejected. Guide assignment revoked.", "success");
    }
    setInspectingProposal(null);
    await loadDashboardData();
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title={`Welcome back, ${currentPersona?.name || "Faculty"}`}
        description="Faculty & Guide Mentorship Console"
      />

      <PageErrorState error={error} onRetry={loadDashboardData} />

      {/* 4-Card KPI Ribbon */}
      {(() => {
        const activeCount = mentoredTeams.filter(
          (t) => t.status !== "Completed" && t.status !== "Archived"
        ).length;
        const completedCount = mentoredTeams.filter((t) => t.status === "Completed").length;
        const pendingProposalsCount = actionQueue?.pendingProposalsCount ?? 0;

        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => router.push("/faculty/teams")}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-300 hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-600">Mentored Teams</p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#0F172A]">
                    {isLoading ? "—" : mentoredTeams.length}
                  </p>
                  <p className="text-[11px] text-slate-600">Assigned student teams</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#047857]" />
            </button>

            <button
              type="button"
              onClick={() => router.push("/faculty/proposals")}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-300 hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-600">Pending Proposals</p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#0F172A]">
                    {isLoading ? "—" : pendingProposalsCount}
                  </p>
                  <p className="text-[11px] text-slate-600">Awaiting endorsement</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#047857]" />
            </button>

            <button
              type="button"
              onClick={() => router.push("/faculty/teams")}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-300 hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-600">Active Projects</p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#0F172A]">
                    {isLoading ? "—" : activeCount}
                  </p>
                  <p className="text-[11px] text-slate-600">Under your mentorship</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => router.push("/faculty/teams")}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-emerald-300 hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-600">Completed Projects</p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#0F172A]">
                    {isLoading ? "—" : completedCount}
                  </p>
                  <p className="text-[11px] text-slate-600">Successfully delivered</p>
                </div>
              </div>
            </button>
          </div>
        );
      })()}

      {/* Middle 2-Column Section: Priority Action Queue + Mentorship Activity */}
      {(() => {
        const queueItems = actionQueue?.items ?? [];
        return (
          <div className="grid items-stretch gap-6 lg:grid-cols-12">
            {/* Left 7 Cols: Priority Action Queue */}
            <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-start gap-2.5">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">Priority Action Queue</h2>
                    <p className="text-xs text-[#64748B]">
                      Review and take action on proposals and weekly logs that need your attention.
                    </p>
                  </div>
                </div>
                {queueItems.length > 0 && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                    {queueItems.length} Pending
                  </span>
                )}
              </div>

              {queueItems.length === 0 && !isLoading ? (
                <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-10 text-center">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-emerald-50/70 to-transparent"
                  />
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#047857] ring-4 ring-emerald-50/60">
                    <ClipboardCheck className="h-7 w-7" />
                  </div>
                  <h3 className="relative mt-4 text-base font-bold text-[#0F172A]">
                    All caught up!
                  </h3>
                  <p className="relative mt-1 max-w-sm text-xs leading-relaxed text-[#64748B]">
                    All weekly progress logbooks and student project proposals have been reviewed.
                  </p>
                </div>
              ) : (
                <div className="flex-1">
                  <ActionQueueTable
                    items={queueItems}
                    isLoading={isLoading}
                    onInspectLog={(item) => setInspectingLog(item)}
                    onInspectProposal={(item) => setInspectingProposal(item)}
                  />
                </div>
              )}
            </div>

            {/* Right 5 Cols: Mentorship Activity */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#047857]" />
                    <h2 className="text-sm font-bold text-[#0F172A]">Mentorship Activity</h2>
                  </div>
                  <span className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-slate-600">
                    Active Term
                  </span>
                </div>

                {mentoredTeams.length > 0 ? (
                  <div className="mt-5 space-y-4">
                    {mentoredTeams.slice(0, 2).map((team) => (
                      <div key={team.teamId} className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                            <div>
                              <p className="text-xs font-semibold text-[#0F172A]">
                                Project assigned to you
                              </p>
                              <p className="text-[11px] text-slate-600 font-mono">{team.teamCode}</p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {String(team.status || "").replace(/([a-z])([A-Z])/g, "$1 $2")}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                            <div>
                              <p className="text-xs font-semibold text-[#0F172A]">
                                Team active &amp; collaborating
                              </p>
                              <p className="text-[11px] text-slate-600">
                                {team.memberCount} {team.memberCount === 1 ? "Student" : "Students"} • {team.domainTag || "General"}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                            {team.sdgCode || "Active"}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                            <div>
                              <p className="text-xs font-semibold text-[#0F172A]">
                                Workspace &amp; artifacts ready
                              </p>
                              <p className="line-clamp-1 text-[11px] text-slate-700">
                                {team.title}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-6 text-xs text-slate-500">
                    Activity will appear here once student teams are assigned to you.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => router.push("/faculty/teams")}
                className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#047857] transition hover:border-emerald-200 hover:bg-emerald-50 cursor-pointer"
              >
                View All Mentored Teams <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Mentored Teams Horizontal Rows */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#047857]" />
            <h2 className="text-sm font-bold text-[#0F172A]">Mentored Project Teams</h2>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => router.push("/faculty/teams")}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            View All ({mentoredTeams.length})
          </Button>
        </div>

        {mentoredTeams.length > 0 ? (
          <div className="space-y-3">
            {mentoredTeams.slice(0, 4).map((team) => (
              <div
                key={team.teamId}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md lg:flex-row lg:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-[#047857]">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                        {team.teamCode}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
                        {team.status}
                      </span>
                    </div>
                    <h3 className="truncate text-base font-bold text-[#0F172A]">
                      {team.title}
                    </h3>
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#64748B]">
                      {team.abstract}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 border-t border-slate-100 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                  <div>
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <FolderOpen className="h-3 w-3" /> Domain
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-[#0F172A]">
                      {team.domainTag || "General"}
                    </p>
                  </div>
                  <div>
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Target className="h-3 w-3" /> SDG
                    </span>
                    <span className="mt-0.5 inline-block rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {team.sdgCode || "SDG-9"}
                    </span>
                  </div>
                  <div>
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Users className="h-3 w-3" /> Team
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-[#0F172A]">
                      {team.memberCount} Students
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push(`/faculty/teams/${team.teamId}?from=dashboard`)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#065F46] cursor-pointer"
                  >
                    Open Workspace <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : !isLoading ? (
          <EmptyState
            title="No mentored teams yet"
            description="No project teams are assigned to your mentorship yet."
          />
        ) : null}
      </div>

      {/* Drawers & Modals */}
      <WeeklyLogInspectionDrawer
        isOpen={Boolean(inspectingLog)}
        onClose={() => setInspectingLog(null)}
        item={inspectingLog}
        onVerify={handleVerifyLog}
      />

      <ProposalReviewDrawer
        isOpen={Boolean(inspectingProposal)}
        onClose={() => setInspectingProposal(null)}
        proposal={inspectingProposal}
        onEndorse={(teamId) => handleOpenDecision(teamId, "endorse")}
        onReturn={(teamId) => handleOpenDecision(teamId, "return")}
        onReject={(teamId) => handleOpenDecision(teamId, "reject")}
      />

      <ProposalDecisionModal
        isOpen={decisionModal.isOpen}
        onClose={() =>
          setDecisionModal((prev) => ({ ...prev, isOpen: false }))
        }
        decisionType={decisionModal.type}
        teamId={decisionModal.teamId}
        teamCode={decisionModal.teamCode}
        onConfirm={handleConfirmDecision}
      />
    </div>
  );
};
