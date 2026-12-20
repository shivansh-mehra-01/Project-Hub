"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Compass,
  Plus,
  BookOpen,
  LayoutDashboard,
  CheckSquare,
  Flag,
  FolderArchive,
  Users,
  Award,
  MessageSquare,
  Check,
  X,
  Clock,
  PlusCircle,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { dynamicEvalApi } from "@/lib/api/dynamicEvalApi";
import { useTeamFormationRealtime } from "@/lib/realtime/useTeamFormationRealtime";
import { useTeamChatUnreadCount } from "@/features/shared/useTeamChatUnreadCount";
import { showToast } from "@/lib/toast";
import { StudioShell } from "./StudioShell";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { TabBar } from "@/design-system/patterns/TabBar";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioErrorBanner,
  StudioSkeleton,
  statusToTone,
  formatStatusLabel,
} from "./StudioPrimitives";
import { WorkspaceOverviewTab } from "./WorkspaceOverviewTab";
import { WorkspaceTasksTab } from "./WorkspaceTasksTab";
import { WorkspaceReviewsTab } from "./WorkspaceReviewsTab";
import { WorkspaceLogsArtifactsTab } from "./WorkspaceLogsArtifactsTab";
import { WorkspaceTeamGuideTab } from "./WorkspaceTeamGuideTab";
import { StartTeamModal } from "./StartTeamModal";
import { TeamChatPanel } from "@/features/shared/TeamChatPanel";

type WorkspaceTab = "overview" | "reviews" | "logs" | "tasks" | "team" | "chat";
type RawTabParam = WorkspaceTab | "milestones" | "board" | "vault" | "submission";

const TABS: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "reviews", label: "Reviews", icon: Flag },
  { id: "logs", label: "Weekly Log", icon: BookOpen },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "chat", label: "Team Chat", icon: MessageSquare },
  { id: "team", label: "Team & Guide", icon: Users },
];

export function StudentWorkspaceStudio() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const paramTab = searchParams?.get("tab") as RawTabParam | null;

  const [realtimeLive, setRealtimeLive] = useState(false);
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [startTeamOpen, setStartTeamOpen] = useState(
    () => searchParams?.get("startTeam") === "1"
  );
  const initialIdeaId = searchParams?.get("ideaId") || undefined;
  const initialTrackId = searchParams?.get("trackId") || undefined;

  const dashboardQuery = useQuery({
    queryKey: ["student", "dashboard"],
    queryFn: () => studentApi.getDashboard(),
  });

  const isAllocated =
    Boolean(dashboardQuery.data?.activeProject) ||
    dashboardQuery.data?.allocationState === "Allocated" ||
    dashboardQuery.data?.allocationState === "PendingGuide";

  const workspaceQuery = useQuery({
    queryKey: ["student", "workspace"],
    queryFn: () => studentApi.getWorkspace(),
    enabled: isAllocated,
  });

  const progressQuery = useQuery({
    queryKey: ["student", "workspace-progress"],
    queryFn: () => studentApi.getWorkspaceProgress(),
    enabled: isAllocated,
  });

  const milestonesQuery = useQuery({
    queryKey: ["student", "workspace-milestones"],
    queryFn: () => studentApi.getWorkspaceMilestones(),
    enabled: isAllocated,
  });

  const rosterQuery = useQuery({
    queryKey: ["student", "team-roster"],
    queryFn: () => studentApi.getCurrentTeamRoster(),
    enabled: isAllocated,
  });

  const invitationsQuery = useQuery({
    queryKey: ["student", "received-invitations"],
    queryFn: () => studentApi.getReceivedInvitations(),
  });

  const phasesQuery = useQuery({
    queryKey: ["student", "dynamic-phases"],
    queryFn: () => dynamicEvalApi.getStudentPhases(),
    enabled: isAllocated,
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["student"] });
  };

  useTeamFormationRealtime(
    (evt) => {
      setRealtimeLive(true);
      if (evt.eventType) {
        refreshAll();
      }
    },
    () => {
      setRealtimeLive(true);
      refreshAll();
    },
    true
  );

  const dashboard = dashboardQuery.data;
  const workspace = workspaceQuery.data;
  const invitations = invitationsQuery.data || [];
  const chatUnreadCount = useTeamChatUnreadCount(
    workspace?.teamId,
    Boolean(workspace?.teamId && workspace?.guideName)
  );

  const EXECUTION_STATUSES = new Set([
    "ActiveBuild",
    "AtRisk",
    "ReadyForViva",
    "Completed",
    "Archived",
  ]);
  const isExecutionUnlocked = Boolean(workspace && EXECUTION_STATUSES.has(workspace.status));
  const isTeamLead = Boolean(rosterQuery.data?.isCallerLead);

  const visibleTabs = isExecutionUnlocked
    ? TABS
    : TABS.filter((t) => t.id === "team" || t.id === "overview");

  const defaultTab: WorkspaceTab = isExecutionUnlocked ? "overview" : "team";
  const normalizedParamTab: WorkspaceTab | null =
    paramTab === "milestones" || paramTab === "vault" || paramTab === "submission"
      ? "reviews"
      : paramTab === "board"
        ? "tasks"
        : paramTab;
  const activeTab: WorkspaceTab =
    normalizedParamTab && visibleTabs.some((t) => t.id === normalizedParamTab)
      ? normalizedParamTab
      : defaultTab;

  const setActiveTab = (tab: RawTabParam) => {
    const params = new URLSearchParams(searchParams?.toString() || "");
    const targetTab: WorkspaceTab =
      tab === "milestones" || tab === "vault" || tab === "submission"
        ? "reviews"
        : tab === "board"
          ? "tasks"
          : tab;
    if (targetTab === defaultTab) {
      params.delete("tab");
    } else {
      params.set("tab", targetTab);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname || "/student", { scroll: false });
  };

  const handleRespondInvitation = async (id: string, accept: boolean) => {
    setInviteBusy(true);
    try {
      if (accept) {
        await studentApi.acceptInvitation(id);
        showToast("Invitation accepted! Welcome to the team.", "success");
      } else {
        await studentApi.rejectInvitation(id);
        showToast("Invitation declined.", "info");
      }
      refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not respond to invitation.", "error");
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <StudioShell
      studentName={dashboard?.identity.fullName}
      usn={dashboard?.identity.usn}
      sessionName={dashboard?.activeSession?.sessionName}
      allocationState={isAllocated ? undefined : dashboard?.allocationState}
      unreadNotifications={dashboard?.unreadNotificationsCount}
      realtimeConnected={realtimeLive}
      headerActions={
        isAllocated && activeTab === "overview" ? (
          <div className="hidden items-center gap-2 sm:flex">
            <StudioButton
              size="sm"
              variant="secondary"
              onClick={() => {
                setActiveTab("logs");
                setQuickLogOpen(true);
              }}
            >
              <BookOpen className="h-3.5 w-3.5" /> Log Week
            </StudioButton>
            {isTeamLead && (
              <StudioButton
                size="sm"
                onClick={() => {
                  setActiveTab("tasks");
                  setQuickTaskOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New Task
              </StudioButton>
            )}
          </div>
        ) : undefined
      }
    >
      {dashboardQuery.isLoading ? (
        <div className="space-y-4">
          <StudioSkeleton className="h-24" />
          <div className="grid gap-4 sm:grid-cols-4">
            <StudioSkeleton className="h-28" />
            <StudioSkeleton className="h-28" />
            <StudioSkeleton className="h-28" />
            <StudioSkeleton className="h-28" />
          </div>
          <StudioSkeleton className="h-64" />
        </div>
      ) : dashboardQuery.isError ? (
        <StudioErrorBanner
          message="Unable to load your student dashboard right now."
          onRetry={() => dashboardQuery.refetch()}
        />
      ) : !isAllocated ? (
        /* Unallocated / Offseason / Archived / NoActiveEnrollment State */
        <div className="space-y-6">
          <StudioCard className="flex flex-col items-start justify-between gap-6 p-7 md:flex-row md:items-center">
            <div className="max-w-xl space-y-2">
              <StudioBadge tone={statusToTone(dashboard?.allocationState)}>
                {dashboard?.allocationState || "Unallocated"}
              </StudioBadge>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {dashboard?.allocationState === "Unallocated"
                  ? "Ready to join or start your project team"
                  : `Academic Status: ${dashboard?.allocationState}`}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <StudioButton onClick={() => setStartTeamOpen(true)}>
                <PlusCircle className="h-4 w-4" /> Start a Team
              </StudioButton>
              <Link href="/student/explore">
                <StudioButton variant="secondary">
                  <Compass className="h-4 w-4" /> Explore Teams &amp; Ideas
                </StudioButton>
              </Link>
            </div>
          </StudioCard>

          <StartTeamModal
            isOpen={startTeamOpen}
            onClose={() => {
              setStartTeamOpen(false);
              if (searchParams?.get("startTeam")) {
                router.replace(pathname, { scroll: false });
              }
            }}
            initialIdeaId={initialIdeaId}
            initialTrackId={initialTrackId}
            onCreated={() => {
              setStartTeamOpen(false);
              if (searchParams?.get("startTeam")) {
                router.replace(pathname, { scroll: false });
              }
              refreshAll();
            }}
          />

          {/* Pending Received Invitations */}
          {invitations.filter((i) => i.status === "Pending").length > 0 && (
            <StudioCard className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Team Invitations Waiting for You
              </h2>
              <div className="space-y-2.5">
                {invitations
                  .filter((i) => i.status === "Pending")
                  .map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {inv.projectTitle || inv.teamCode || "Project Team"}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Invited by {inv.inviterName || "Team Lead"}
                          {inv.message ? ` • "${inv.message}"` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StudioButton
                          size="sm"
                          loading={inviteBusy}
                          onClick={() => handleRespondInvitation(inv.id, true)}
                        >
                          <Check className="h-3.5 w-3.5" /> Accept
                        </StudioButton>
                        <StudioButton
                          size="sm"
                          variant="secondary"
                          loading={inviteBusy}
                          onClick={() => handleRespondInvitation(inv.id, false)}
                        >
                          <X className="h-3.5 w-3.5" /> Decline
                        </StudioButton>
                      </div>
                    </div>
                  ))}
              </div>
            </StudioCard>
          )}
        </div>
      ) : workspaceQuery.isLoading ? (
        <div className="space-y-4">
          <StudioSkeleton className="h-24" />
          <StudioSkeleton className="h-72" />
        </div>
      ) : workspaceQuery.isError || !workspace ? (
        <StudioErrorBanner
          message="Could not load your active project workspace."
          onRetry={() => workspaceQuery.refetch()}
        />
      ) : (
        <div className="space-y-5">
          {/* Original PageHeader + TabBar */}
          <PageHeader
            title={workspace.title}
            description={dashboard?.activeProject?.trackName}
            badge={
              <div className="flex items-center gap-2">
                <StudioBadge tone="neutral">{workspace.teamCode}</StudioBadge>
                <StudioBadge tone={statusToTone(workspace.status)}>
                  {formatStatusLabel(workspace.status)}
                </StudioBadge>
              </div>
            }
            actions={
              isExecutionUnlocked && activeTab === "overview" ? (
                <div className="flex items-center gap-2">
                  <StudioButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setActiveTab("logs");
                      setQuickLogOpen(true);
                    }}
                  >
                    <BookOpen className="h-3.5 w-3.5" /> Log Week
                  </StudioButton>
                  {isTeamLead && (
                    <StudioButton
                      size="sm"
                      onClick={() => {
                        setActiveTab("tasks");
                        setQuickTaskOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> New Task
                    </StudioButton>
                  )}
                </div>
              ) : undefined
            }
          />

          <TabBar
            ariaLabel="Student Workspace Sections"
            activeTab={activeTab}
            onChange={(id) => setActiveTab(id as WorkspaceTab)}
            tabs={visibleTabs.map((t) => {
              const Icon = t.icon;
              return {
                id: t.id,
                label: t.label,
                icon: <Icon className="h-3.5 w-3.5" />,
                count: t.id === "chat" && chatUnreadCount > 0 ? chatUnreadCount : undefined,
              };
            })}
          />

          {/* Compact 3-Step Pre-Execution Progress Bar */}
          {!isExecutionUnlocked && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  1. Problem Statement ✓
                </span>
                <span className="text-slate-400">→</span>
                <span
                  className={
                    workspace.status === "Draft"
                      ? "inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-1 font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                      : "inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  }
                >
                  2. Team Formation ({workspace.members?.length ?? 0} members)
                  {workspace.status !== "Draft" ? " ✓" : ""}
                </span>
                <span className="text-slate-400">→</span>
                <span
                  className={
                    workspace.status !== "Draft"
                      ? "inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      : "inline-flex items-center gap-1.5 rounded-full bg-slate-200/70 px-2.5 py-1 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  }
                >
                  3. Approval & Guide
                  {workspace.status !== "Draft" ? ` (${workspace.status})` : ""}
                </span>
              </div>
              {activeTab !== "team" && (
                <StudioButton size="sm" variant="secondary" onClick={() => setActiveTab("team")}>
                  Open Team & Guide
                </StudioButton>
              )}
            </div>
          )}

          {/* Active Workspace Module */}
          {activeTab === "overview" && (
            <WorkspaceOverviewTab
              workspace={workspace}
              progress={progressQuery.data}
              milestones={milestonesQuery.data || workspace.milestones || []}
              deliverablePhases={(phasesQuery.data || []).filter((p) => p.requiresDeliverable)}
              invitations={invitations}
              isTeamLead={isTeamLead}
              isExecutionUnlocked={isExecutionUnlocked}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onQuickLog={() => {
                setActiveTab("logs");
                setQuickLogOpen(true);
              }}
              onQuickTask={() => {
                setActiveTab("tasks");
                setQuickTaskOpen(true);
              }}
            />
          )}

          {activeTab === "team" && <WorkspaceTeamGuideTab onRefreshAll={refreshAll} />}

          {isExecutionUnlocked && (
            <>
              {activeTab === "reviews" && <WorkspaceReviewsTab />}

              {activeTab === "tasks" && (
                <WorkspaceTasksTab
                  tasks={workspace.tasks || []}
                  members={workspace.members || []}
                  isTeamLead={isTeamLead}
                  onRefresh={refreshAll}
                  externalCreateOpen={quickTaskOpen}
                  onExternalCreateClose={() => setQuickTaskOpen(false)}
                />
              )}

              {activeTab === "logs" && (
                <WorkspaceLogsArtifactsTab
                  logs={workspace.weeklyLogs || []}
                  artifacts={workspace.artifacts || []}
                  onRefresh={refreshAll}
                  externalLogOpen={quickLogOpen}
                  onExternalLogClose={() => setQuickLogOpen(false)}
                />
              )}

              {activeTab === "chat" && (
                <TeamChatPanel
                  teamId={workspace.teamId}
                  teamCode={workspace.teamCode}
                  guideName={workspace.guideName}
                />
              )}
            </>
          )}
        </div>
      )}
    </StudioShell>
  );
}
