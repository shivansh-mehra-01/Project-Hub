"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Users,
  ArrowRight,
  Sparkles,
  BookOpen,
  Target,
  Lightbulb,
  GraduationCap,
  UserCheck,
  Layers,
  Calendar,
  FolderArchive,
  Flag,
  Plus,
} from "lucide-react";
import type {
  ProjectMilestoneDto,
  ProjectProgressDto,
  StudentWorkspaceDto,
  TeamInvitationDto,
} from "@/lib/api/types";
import type { TeamPhaseStatusDto } from "@/lib/api/dynamicEvalApi";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioProgressBar,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";

export function WorkspaceOverviewTab({
  workspace,
  progress,
  milestones,
  deliverablePhases = [],
  invitations,
  isTeamLead = false,
  isExecutionUnlocked = true,
  onNavigateTab,
  onQuickLog,
}: {
  workspace: StudentWorkspaceDto;
  progress?: ProjectProgressDto;
  milestones: ProjectMilestoneDto[];
  deliverablePhases?: TeamPhaseStatusDto[];
  invitations: TeamInvitationDto[];
  isTeamLead?: boolean;
  isExecutionUnlocked?: boolean;
  onNavigateTab: (tab: "tasks" | "reviews" | "milestones" | "logs" | "team" | "submission") => void;
  onQuickLog: () => void;
  onQuickTask: () => void;
}) {
  const tasks = workspace.tasks || [];
  const logs = workspace.weeklyLogs || [];
  const artifacts = workspace.artifacts || [];
  const members = workspace.members || [];

  const completedTasks = progress?.completedTasks ?? tasks.filter((t) => t.status === "Done").length;
  const totalTasks = progress?.totalTasks ?? tasks.length;
  const completionPct =
    progress?.completionPercentage ??
    (totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0);

  const statusCounts = [
    { label: "Todo", count: progress?.todoTasks ?? tasks.filter((t) => t.status === "Todo").length },
    {
      label: "In Progress",
      count: progress?.inProgressTasks ?? tasks.filter((t) => t.status === "InProgress").length,
    },
    {
      label: "In Review",
      count: progress?.inReviewTasks ?? tasks.filter((t) => t.status === "InReview").length,
    },
    { label: "Done", count: completedTasks },
    {
      label: "Blocked",
      count: progress?.blockedTasks ?? tasks.filter((t) => t.status === "Blocked").length,
    },
  ];

  const approvedMilestones = milestones.filter((m) => m.status === "Approved").length;
  const overdueMilestones = milestones.filter((m) => m.isOverdue && m.status !== "Approved");
  const revisionMilestones = milestones.filter((m) => m.status === "RevisionRequested");
  const nextMilestone =
    milestones.find((m) => m.status === "Pending" || m.status === "RevisionRequested") ||
    milestones[0];

  const uploadedArtifacts =
    deliverablePhases.length > 0
      ? deliverablePhases.filter((p) => Boolean(p.submission)).length
      : artifacts.filter((a) => Boolean(a.fileName || a.storageKey)).length;
  const totalDeliverableSlots = deliverablePhases.length > 0 ? deliverablePhases.length : artifacts.length || 4;
  const pendingInvites = invitations.filter((i) => i.status === "Pending");
  const latestLog =
    logs.length > 0 ? [...logs].sort((a, b) => b.weekNumber - a.weekNumber)[0] : null;

  const feedbackItems = [
    ...milestones
      .filter((m) => Boolean(m.reviewFeedback))
      .map((m) => ({
        id: `m-${m.id}`,
        source: `Milestone: ${m.title}`,
        note: m.reviewFeedback!,
        status: m.status,
      })),
    ...deliverablePhases
      .filter((p) => Boolean(p.submission?.reviewerRemarks))
      .map((p) => ({
        id: `p-${p.phaseId}`,
        source: `Deliverable: ${p.deliverableLabel || p.name}`,
        note: p.submission!.reviewerRemarks!,
        status: p.submission!.status,
      })),
  ].slice(0, 3);

  const hasAlerts =
    overdueMilestones.length > 0 ||
    revisionMilestones.length > 0 ||
    workspace.missedLogStreak > 0 ||
    pendingInvites.length > 0;

  return (
    <div className="space-y-5">
      {/* Band 1: Priority Attention Strip */}
      {hasAlerts && (
        <div className="grid gap-3 md:grid-cols-2">
          {overdueMilestones.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                <div className="text-xs">
                  <span className="font-semibold text-[#991B1B]">
                    {overdueMilestones.length} Overdue Milestone
                    {overdueMilestones.length > 1 ? "s" : ""}:
                  </span>{" "}
                  <span className="text-[#B91C1C]">
                    {overdueMilestones[0].title} ({formatShortDate(overdueMilestones[0].targetDateUtc)})
                  </span>
                </div>
              </div>
              <StudioButton size="sm" variant="secondary" onClick={() => onNavigateTab("milestones")}>
                Review
              </StudioButton>
            </div>
          )}

          {revisionMilestones.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5">
              <div className="flex items-center gap-2.5 text-xs">
                <Clock className="h-4 w-4 shrink-0 text-[#D97706]" />
                <span>
                  <strong className="text-[#92400E]">Revision Requested:</strong>{" "}
                  <span className="text-[#B45309]">{revisionMilestones[0].title}</span>
                </span>
              </div>
              <StudioButton size="sm" variant="secondary" onClick={() => onNavigateTab("milestones")}>
                Update
              </StudioButton>
            </div>
          )}

          {workspace.missedLogStreak > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5">
              <div className="flex items-center gap-2.5 text-xs">
                <BookOpen className="h-4 w-4 shrink-0 text-[#D97706]" />
                <span>
                  <strong className="text-[#92400E]">
                    {workspace.missedLogStreak} Missed Log{workspace.missedLogStreak > 1 ? "s" : ""}:
                  </strong>{" "}
                  <span className="text-[#B45309]">Submit your weekly update</span>
                </span>
              </div>
              <StudioButton size="sm" variant="secondary" onClick={onQuickLog}>
                Log Week
              </StudioButton>
            </div>
          )}

          {pendingInvites.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5">
              <div className="flex items-center gap-2.5 text-xs">
                <Sparkles className="h-4 w-4 shrink-0 text-[#047857]" />
                <span>
                  <strong className="text-[#065F46]">
                    {pendingInvites.length} Team Invitation{pendingInvites.length > 1 ? "s" : ""}
                  </strong>{" "}
                  <span className="text-[#047857]">waiting for response</span>
                </span>
              </div>
              <StudioButton size="sm" variant="secondary" onClick={() => onNavigateTab("team")}>
                View
              </StudioButton>
            </div>
          )}
        </div>
      )}

      {/* Band 2: Pre-Execution Status OR 4 Execution KPIs */}
      {!isExecutionUnlocked ? (
        <StudioCard className="flex flex-wrap items-center justify-between gap-4 border-emerald-200/80 bg-emerald-50/40">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <StudioBadge tone="amber">{workspace.status}</StudioBadge>
              <span className="text-xs font-semibold text-[#0F172A]">
                Team &amp; Proposal Approval in Progress
              </span>
            </div>
            <p className="text-xs text-[#475569]">
              Tasks, Milestones, Weekly Logs, and Deliverables unlock automatically once your team
              completes Guide, Coordinator, and HOD sign-off.
            </p>
          </div>
          <StudioButton size="sm" onClick={() => onNavigateTab("team")}>
            Manage Team &amp; Guide <ArrowRight className="h-3.5 w-3.5" />
          </StudioButton>
        </StudioCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
        <StudioCard className="flex flex-col justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
              <Target className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs font-medium text-[#64748B]">Sprint Tasks (Optional)</span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums text-[#0F172A]">
                  {completionPct}%
                </span>
                <span className="text-xs text-[#64748B]">
                  ({completedTasks}/{totalTasks} tasks)
                </span>
              </div>
            </div>
          </div>
          <div className="mt-3">
            <StudioProgressBar value={completionPct} />
          </div>
        </StudioCard>

        <StudioCard className="flex flex-col justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <Calendar className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs font-medium text-[#64748B]">Weekly Logbook</span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums text-[#0F172A]">
                  {logs.length}
                </span>
                <span className="text-xs text-[#64748B]">weeks logged</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onQuickLog}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#047857] hover:underline"
          >
            Submit weekly log <ArrowRight className="h-3 w-3" />
          </button>
        </StudioCard>

        <StudioCard className="flex flex-col justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <FolderArchive className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-xs font-medium text-[#64748B]">Reviews &amp; Documents</span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums text-[#0F172A]">
                  {uploadedArtifacts}
                </span>
                <span className="text-xs text-[#64748B]">of {totalDeliverableSlots} checkpoints</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("reviews")}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#047857] hover:underline"
          >
            Open reviews <ArrowRight className="h-3 w-3" />
          </button>
        </StudioCard>
      </div>
      )}

      {/* Band 3: Organized 2-Column Grid (2 Balanced Cards Left, 2 Balanced Cards Right) */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left Column (2/3 width) */}
        <div className="space-y-5 lg:col-span-2">
          {/* Card 1: Project Brief & Scope */}
          <StudioCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#047857]" />
                <h3 className="text-sm font-semibold text-[#0F172A]">Project Brief &amp; Scope</h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {workspace.domainTag && <StudioBadge tone="emerald">{workspace.domainTag}</StudioBadge>}
                {workspace.sdgCode && <StudioBadge tone="sky">{workspace.sdgCode}</StudioBadge>}
              </div>
            </div>

            {(() => {
              const raw = workspace.abstract?.trim() || "";
              const psMatch = raw.match(/Problem Statement:\s*([\s\S]*?)(?=\n\s*Proposed Solution:|$)/i);
              const solMatch = raw.match(/Proposed Solution:\s*([\s\S]*)/i);
              if (psMatch || solMatch) {
                return (
                  <div className="space-y-2.5">
                    {psMatch?.[1]?.trim() && (
                      <div className="flex items-start gap-3 rounded-xl bg-slate-50/90 p-3.5 border border-slate-100">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100/80 text-[#047857]">
                          <Target className="h-4 w-4" />
                        </div>
                        <p className="text-xs leading-relaxed text-[#334155]">
                          <strong className="text-[#0F172A]">Problem Statement:</strong>{" "}
                          {psMatch[1].trim()}
                        </p>
                      </div>
                    )}
                    {solMatch?.[1]?.trim() && (
                      <div className="flex items-start gap-3 rounded-xl bg-slate-50/90 p-3.5 border border-slate-100">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100/80 text-[#047857]">
                          <Lightbulb className="h-4 w-4" />
                        </div>
                        <p className="text-xs leading-relaxed text-[#334155]">
                          <strong className="text-[#0F172A]">Proposed Solution:</strong>{" "}
                          {solMatch[1].trim()}
                        </p>
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <p className="text-sm leading-relaxed text-[#334155]">
                  {raw || "No abstract added yet."}
                </p>
              );
            })()}

            <div className="grid gap-3 border-t border-[#E2E8F0] pt-3.5 text-xs sm:grid-cols-3">
              <div className="flex items-center gap-3">
                <GraduationCap className="h-6 w-6 shrink-0 text-[#047857]" />
                <div>
                  <span className="block text-[11px] text-[#64748B]">Faculty Guide</span>
                  <span className="font-semibold text-[#0F172A]">
                    {workspace.guideName
                      ? workspace.guideName
                      : workspace.preferredGuideName
                      ? `${workspace.preferredGuideName} (Requested)`
                      : "Pending allocation"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3 sm:border-l sm:border-[#E2E8F0] sm:pl-4">
                <UserCheck className="h-6 w-6 shrink-0 text-[#047857]" />
                <div>
                  <span className="block text-[11px] text-[#64748B]">Coordinator</span>
                  <span className="font-semibold text-[#0F172A]">
                    {workspace.coordinatorName || "—"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3 sm:border-l sm:border-[#E2E8F0] sm:pl-4">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 fill-[#0F172A]"
                >
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
                <div>
                  <span className="block text-[11px] text-[#64748B]">Repository</span>
                  {workspace.repoUrl ? (
                    <a
                      href={workspace.repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#047857] hover:underline"
                    >
                      Open Repository ↗
                    </a>
                  ) : (
                    <span className="font-semibold text-[#0F172A]">Not linked</span>
                  )}
                </div>
              </div>
            </div>
          </StudioCard>

          {/* Card 2: Unified Milestones & Mentor Feedback */}
          <StudioCard className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-[#047857]" />
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Milestones &amp; Review Feedback
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("milestones")}
                className="text-xs font-medium text-[#047857] hover:underline"
              >
                View all →
              </button>
            </div>

            {nextMilestone ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Next: {nextMilestone.title}
                  </span>
                  <StudioBadge tone={statusToTone(nextMilestone.status)}>
                    {nextMilestone.status}
                  </StudioBadge>
                </div>
                <p className="mt-1 text-xs text-[#475569]">{nextMilestone.description}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                  <span>Due {formatShortDate(nextMilestone.targetDateUtc)}</span>
                  <span>•</span>
                  <span>Min tasks: {nextMilestone.requiredTaskCompletionPercentage}%</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-3 text-center">
                <svg
                  viewBox="0 0 96 80"
                  aria-hidden="true"
                  className="mb-2 h-11 w-14"
                >
                  <path
                    d="M16 58c-4-9-2-20 5-25 4 8 4 17 0 25h-5zm58 0c4-9 2-20-5-25-4 8-4 17 0 25h5z"
                    fill="#D1FAE5"
                  />
                  <rect
                    x="27"
                    y="12"
                    width="38"
                    height="50"
                    rx="6"
                    fill="#ECFDF5"
                    stroke="#047857"
                    strokeWidth="2.5"
                  />
                  <rect x="38" y="8" width="16" height="8" rx="3" fill="#047857" />
                  <path
                    d="M35 28l3 3 5-6m-8 16l3 3 5-6"
                    fill="none"
                    stroke="#047857"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M47 29h11M47 42h11"
                    stroke="#6EE7B7"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M68 25l6-6a3 3 0 0 1 4 4l-14 14-5 1 1-5 8-8z"
                    fill="#047857"
                  />
                </svg>
                <p className="text-sm font-semibold text-[#0F172A]">
                  No milestones scheduled yet.
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {isTeamLead
                    ? "Add phase milestones in the Milestones tab."
                    : "Your Team Lead hasn't scheduled any milestones yet."}
                </p>
                {isTeamLead && (
                  <div className="mt-2.5">
                    <StudioButton size="sm" onClick={() => onNavigateTab("milestones")}>
                      <Plus className="h-3.5 w-3.5" /> Add Milestone
                    </StudioButton>
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-[#E2E8F0] pt-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Recent Reviewer Notes
              </p>
              {feedbackItems.length > 0 ? (
                <div className="space-y-2">
                  {feedbackItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A]">{item.source}</p>
                        <p className="text-[#475569]">{item.note}</p>
                      </div>
                      <StudioBadge tone={statusToTone(item.status)}>{item.status}</StudioBadge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">
                  No mentor or reviewer comments yet.
                </p>
              )}
            </div>
          </StudioCard>
        </div>

        {/* Right Column (1/3 width) */}
        <div className="space-y-5">
          {/* Card 1: Team Pulse */}
          <StudioCard className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#047857]" />
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Team Pulse ({members.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("team")}
                className="text-xs font-medium text-[#047857] hover:underline cursor-pointer"
              >
                {isTeamLead ? "Manage →" : "View Team →"}
              </button>
            </div>
            <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0]">
              {members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#0F172A]">{m.fullName}</p>
                    <p className="truncate text-[11px] text-[#64748B]">{m.enrollmentCode}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {m.isTeamLead && <StudioBadge tone="emerald">Lead</StudioBadge>}
                    <StudioBadge tone="neutral">
                      {m.moduleResponsibility || "Member"}
                    </StudioBadge>
                  </div>
                </div>
              ))}
            </div>
          </StudioCard>

          {/* Card 2: Engineering Activity (Sprint Breakdown + Latest Log) */}
          <StudioCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">Engineering Activity</h3>
              <button
                type="button"
                onClick={() => onNavigateTab("tasks")}
                className="text-xs font-medium text-[#047857] hover:underline"
              >
                Board →
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5 text-center">
              {statusCounts.map((s) => (
                <div
                  key={s.label}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-2"
                >
                  <p className="text-sm font-bold tabular-nums text-[#0F172A]">{s.count}</p>
                  <p className="truncate text-[10px] text-[#64748B]">{s.label}</p>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E2E8F0] pt-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Latest Weekly Log
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab("logs")}
                  className="text-[11px] font-medium text-[#047857] hover:underline"
                >
                  All logs
                </button>
              </div>
              {latestLog ? (
                <div className="space-y-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="flex items-center justify-between">
                    <StudioBadge tone="indigo">Week {latestLog.weekNumber}</StudioBadge>
                    <span className="text-[11px] text-[#64748B]">
                      {latestLog.hoursLogged}h • {latestLog.gitCommitCount} commits
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-[#334155]">
                    {latestLog.accomplishmentsSummary}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">No weekly logs submitted yet.</p>
              )}
            </div>
          </StudioCard>
        </div>
      </div>
    </div>
  );
}
