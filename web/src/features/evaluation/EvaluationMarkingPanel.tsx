"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Lock,
  Save,
  Search,
  Send,
  Unlock,
} from "lucide-react";
import { evalApi, MarkingStageViewDto, TeamMarkingWorkspaceDto } from "@/lib/api/evalApi";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { showToast } from "@/lib/toast";

interface EvaluationMarkingPanelProps {
  trackId?: string;
  teamId?: string;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function markedByLabel(v: string): string {
  if (v === "Guide") return "Guide";
  if (v === "HodOrCoordinator") return "HOD / Coordinator";
  return "Guide / Coord / HOD";
}

function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function entryKey(stageId: string, itemId: string | null, studentId: string | null): string {
  return `${stageId}::${itemId ?? "STAGE"}::${studentId ?? "TEAM"}`;
}

export const EvaluationMarkingPanel: React.FC<EvaluationMarkingPanelProps> = ({
  trackId,
  teamId: fixedTeamId,
}) => {
  const queryClient = useQueryClient();
  const isTrackMode = Boolean(trackId) && !fixedTeamId;

  const [selectedTeamId, setSelectedTeamId] = useState<string>(fixedTeamId || "");
  const [teamSearch, setTeamSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState<"ALL" | "PENDING" | "LOCKED">("ALL");
  const [activeStageId, setActiveStageId] = useState<string>("");

  const [marksMap, setMarksMap] = useState<Record<string, string>>({});
  const [absentMap, setAbsentMap] = useState<Record<string, boolean>>({});
  const [subFeedbackMap, setSubFeedbackMap] = useState<Record<string, string>>({});
  const [unlockReason, setUnlockReason] = useState("");
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const teamsQuery = useQuery({
    queryKey: ["eval", "marking-teams", trackId],
    queryFn: () => evalApi.getTrackMarkingTeams(trackId!),
    enabled: isTrackMode,
  });

  const filteredTeams = useMemo(() => {
    const list = teamsQuery.data?.teams ?? [];
    const q = teamSearch.trim().toLowerCase();
    return list.filter((t) => {
      const allLocked = t.totalStagesCount > 0 && t.lockedStagesCount >= t.totalStagesCount;
      if (teamFilter === "LOCKED" && !allLocked) return false;
      if (teamFilter === "PENDING" && allLocked) return false;
      if (!q) return true;
      return (
        t.teamCode.toLowerCase().includes(q) ||
        t.teamName.toLowerCase().includes(q) ||
        t.projectTitle.toLowerCase().includes(q) ||
        (t.guideName || "").toLowerCase().includes(q)
      );
    });
  }, [teamsQuery.data?.teams, teamSearch, teamFilter]);

  const activeTeamId = fixedTeamId || selectedTeamId;

  const workspaceQuery = useQuery({
    queryKey: ["eval", "marking-team", activeTeamId],
    queryFn: () => evalApi.getTeamMarkingWorkspace(activeTeamId),
    enabled: Boolean(activeTeamId),
  });

  const workspace: TeamMarkingWorkspaceDto | undefined = workspaceQuery.data;
  const stages = workspace?.stages ?? [];
  const activeStageView: MarkingStageViewDto | undefined =
    stages.find((s) => s.stage.id === activeStageId) ?? stages[0];

  useEffect(() => {
    if (!workspace) return;
    const nextMarks: Record<string, string> = {};
    const nextAbsent: Record<string, boolean> = {};
    const nextSubFb: Record<string, string> = {};

    for (const sv of workspace.stages) {
      for (const sub of sv.submissions ?? []) {
        nextSubFb[sub.id] = sub.reviewFeedback ?? "";
      }
      for (const sc of sv.scores) {
        const k = entryKey(sv.stage.id, sc.itemId ?? null, sc.studentId ?? null);
        nextMarks[k] = sc.marks === null || sc.marks === undefined ? "" : String(sc.marks);
        nextAbsent[k] = Boolean(sc.isAbsent);
      }
    }
    setMarksMap(nextMarks);
    setAbsentMap(nextAbsent);
    setSubFeedbackMap(nextSubFb);
  }, [workspace]);

  const invalidateAll = async () => {
    await Promise.all([
      activeTeamId ? queryClient.invalidateQueries({ queryKey: ["eval", "marking-team", activeTeamId] }) : Promise.resolve(),
      trackId ? queryClient.invalidateQueries({ queryKey: ["eval", "marking-teams", trackId] }) : Promise.resolve(),
      trackId ? queryClient.invalidateQueries({ queryKey: ["eval", "results", trackId] }) : Promise.resolve(),
    ]);
  };

  const handleSaveScores = async (sv: MarkingStageViewDto, submit: boolean) => {
    if (!workspace) return;
    const st = sv.stage;
    const entries: { itemId: string; studentId?: string | null; marks?: number | null; isAbsent: boolean }[] = [];

    try {
      for (const it of st.items) {
        if (it.scope === "Team") {
          const k = entryKey(st.id, it.id ?? null, null);
          const raw = marksMap[k] ?? "";
          const num = raw === "" ? null : Number(raw);
          if (num !== null && (Number.isNaN(num) || num < 0 || num > it.maxMarks)) {
            throw new Error(`'${it.title}' marks must be between 0 and ${it.maxMarks}.`);
          }
          entries.push({ itemId: it.id!, studentId: null, marks: num, isAbsent: false });
        } else {
          for (const m of workspace.members) {
            const abKey = entryKey(st.id, "ABSENT", m.userId);
            const k = entryKey(st.id, it.id ?? null, m.userId);
            const isAbsent = Boolean(absentMap[abKey] ?? absentMap[k]);
            const raw = marksMap[k] ?? "";
            const num = isAbsent ? null : raw === "" ? null : Number(raw);
            if (!isAbsent && num !== null && (Number.isNaN(num) || num < 0 || num > it.maxMarks)) {
              throw new Error(`${m.fullName} — '${it.title}' must be between 0 and ${it.maxMarks}.`);
            }
            entries.push({ itemId: it.id!, studentId: m.userId, marks: num, isAbsent });
          }
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Invalid marks.", "error");
      return;
    }

    setBusy(submit ? "submit" : "draft");
    try {
      await evalApi.saveStageScores(workspace.teamId, st.id, {
        submit,
        entries,
      });
      await invalidateAll();
      showToast(submit ? "Marks submitted." : "Draft saved.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save marks.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handleLock = async (sv: MarkingStageViewDto) => {
    if (!workspace) return;
    setBusy("lock");
    try {
      await evalApi.lockStageScores(workspace.teamId, sv.stage.id);
      await invalidateAll();
      showToast("Stage locked & published.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to lock.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handleUnlock = async (sv: MarkingStageViewDto) => {
    if (!workspace) return;
    if (!unlockReason.trim()) {
      showToast("Enter a reason to unlock.", "error");
      return;
    }
    setBusy("unlock");
    try {
      await evalApi.unlockStageScores(workspace.teamId, sv.stage.id, unlockReason.trim());
      setUnlockOpen(false);
      setUnlockReason("");
      await invalidateAll();
      showToast("Stage unlocked.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to unlock.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handleReviewSubmission = async (
    submissionId: string,
    decision: "Approved" | "RevisionRequested"
  ) => {
    const feedback = (subFeedbackMap[submissionId] ?? "").trim();
    if (decision === "RevisionRequested" && !feedback) {
      showToast("Add feedback before requesting a revision.", "error");
      return;
    }
    setBusy(decision);
    try {
      await evalApi.reviewSubmission(submissionId, decision, feedback);
      await invalidateAll();
      showToast(decision === "Approved" ? "Approved." : "Revision requested.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Review failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  // ==================== 1. TEAMS LIST ====================
  if (isTrackMode && !activeTeamId) {
    if (teamsQuery.isLoading) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          Loading teams...
        </div>
      );
    }

    if (teamsQuery.data && !teamsQuery.data.hasPublishedPlan) {
      return (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-2">
          <ClipboardCheck className="w-7 h-7 mx-auto text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900">Publish Evaluation Plan First</h3>
          <p className="text-xs text-slate-500">
            Publish the evaluation plan before marking teams.
          </p>
        </div>
      );
    }

    const totalTeams = teamsQuery.data?.teams.length ?? 0;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={teamSearch}
              onChange={(e) => setTeamSearch(e.target.value)}
              placeholder="Search team, code, or guide..."
              className="h-9 pl-9 text-sm bg-white"
            />
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
            {(["ALL", "PENDING", "LOCKED"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setTeamFilter(f)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  teamFilter === f
                    ? "bg-emerald-50 text-emerald-800 font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {f === "ALL" ? `All (${totalTeams})` : f === "PENDING" ? "Pending" : "Locked"}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredTeams.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">No teams found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-5 font-semibold">Team</th>
                    <th className="py-3 px-4 font-semibold">Project</th>
                    <th className="py-3 px-4 font-semibold">Guide</th>
                    <th className="py-3 px-4 font-semibold text-right">Score</th>
                    <th className="py-3 px-4 font-semibold text-center">Status</th>
                    <th className="py-3 px-5 w-20"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTeams.map((t) => {
                    const allLocked = t.totalStagesCount > 0 && t.lockedStagesCount >= t.totalStagesCount;
                    return (
                      <tr
                        key={t.teamId}
                        onClick={() => {
                          setSelectedTeamId(t.teamId);
                          setActiveStageId("");
                          setUnlockOpen(false);
                        }}
                        className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{t.teamName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{t.teamCode}</div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 max-w-xs truncate">{t.projectTitle}</td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{t.guideName || "—"}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {t.earnedMarks} <span className="font-normal text-slate-400">/ {t.totalMaxMarks}</span>
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold ${
                              allLocked ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {allLocked ? "Locked" : `${t.lockedStagesCount}/${t.totalStagesCount} Locked`}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <span className="font-semibold text-emerald-700">Open →</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== 2. CLEAN TEAM MARKING SCREEN ====================
  if (workspaceQuery.isLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
        Loading scorecard...
      </div>
    );
  }

  if (!workspace?.plan) {
    return (
      <div className="space-y-4">
        {isTrackMode && (
          <button
            type="button"
            onClick={() => setSelectedTeamId("")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Teams
          </button>
        )}
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-2">
          <Clock className="w-7 h-7 mx-auto text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900">No Evaluation Plan Published</h3>
          <p className="text-xs text-slate-500">Publish the evaluation plan before entering marks.</p>
        </div>
      </div>
    );
  }

  const teamItems = activeStageView?.stage.items.filter((i) => i.scope === "Team") ?? [];
  const individualItems = activeStageView?.stage.items.filter((i) => i.scope === "Individual") ?? [];
  const slots = activeStageView?.stage.submissionSlots ?? [];
  const readOnly = !activeStageView?.canCurrentUserMark;
  const submittedCount = activeStageView
    ? slots.filter((sl) => activeStageView.submissions.some((s) => s.submissionSlotId === sl.id)).length
    : 0;

  const liveTeamSum = activeStageView
    ? teamItems.reduce((sum, it) => {
        const val = marksMap[entryKey(activeStageView.stage.id, it.id ?? null, null)];
        return sum + (val === "" || val === undefined ? 0 : Number(val) || 0);
      }, 0)
    : 0;
  const teamMaxSum = teamItems.reduce((a, b) => a + b.maxMarks, 0);
  const indMaxSum = individualItems.reduce((a, b) => a + b.maxMarks, 0);

  return (
    <div className="space-y-5">
      {isTrackMode && (
        <button
          type="button"
          onClick={() => {
            setSelectedTeamId("");
            setUnlockOpen(false);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Teams
        </button>
      )}

      {/* Team Summary Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-800">{workspace.teamName}</span>
            <span>·</span>
            <span className="font-mono">{workspace.teamCode}</span>
            {workspace.guideName && (
              <>
                <span>·</span>
                <span>Guide: {workspace.guideName}</span>
              </>
            )}
          </div>
          <h3 className="text-base font-bold text-slate-900 mt-1 truncate">{workspace.projectTitle}</h3>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          {(!workspace.isStudentView ||
            (workspace.stages.length > 0 && workspace.stages.every((s) => s.stageStatus === "Locked"))) && (
            <a
              href={evalApi.getRecordPdfUrl(workspace.teamId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </a>
          )}
          <div className="text-right">
            <div className="text-xs text-slate-500">Total Score</div>
            <div className="font-mono tabular-nums text-xl font-bold text-slate-900">
              {workspace.totalEarnedMarks}{" "}
              <span className="text-sm font-normal text-slate-400">/ {workspace.totalMaxMarks}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Stage Underline Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        {stages.map((sv, idx) => {
          const isActive = activeStageView?.stage.id === sv.stage.id;
          return (
            <button
              key={sv.stage.id}
              type="button"
              onClick={() => {
                setActiveStageId(sv.stage.id);
                setUnlockOpen(false);
              }}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
                isActive ? "border-emerald-700 text-emerald-800 font-semibold" : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{idx + 1}. {sv.stage.title}</span>
              <span
                className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                  sv.stageStatus === "Locked" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                }`}
              >
                {sv.teamEarnedMarks}/{sv.stage.maxMarks}
              </span>
            </button>
          );
        })}
      </div>

      {activeStageView && (
        <div className="space-y-6">
          {/* Subtle 1-line metadata */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 -mt-2">
            <span>
              {markedByLabel(activeStageView.stage.markedBy)} · Due {formatDate(activeStageView.stage.dueDateUtc)}
            </span>
            <span className={activeStageView.stageStatus === "Locked" ? "text-emerald-700 font-medium" : ""}>
              {activeStageView.stageStatus}
            </span>
          </div>

          {/* Documents (hidden completely when stage has no upload slots) */}
          {slots.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-semibold text-slate-800">Documents</h4>
                <span className="text-xs font-mono text-slate-500">
                  {submittedCount}/{slots.length}
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {slots.map((slot) => {
                        const sub = activeStageView.submissions.find((x) => x.submissionSlotId === slot.id);
                        return (
                          <tr key={slot.id} className="hover:bg-slate-50/40">
                            <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">
                              {slot.label}
                              <span className="ml-2 font-mono text-[10px] text-slate-400">
                                {slot.slotType === "Url" ? "URL" : "FILE"}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              {!sub ? (
                                <span className="text-slate-400">Not submitted</span>
                              ) : (
                                <div className="flex items-center gap-3">
                                  {sub.fileName && (
                                    <a
                                      href={evalApi.getSubmissionDownloadUrl(sub.id)}
                                      className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                                    >
                                      <Download className="w-3.5 h-3.5" /> {sub.fileName}
                                    </a>
                                  )}
                                  {sub.externalUrl && safeExternalUrl(sub.externalUrl) && (
                                    <a
                                      href={safeExternalUrl(sub.externalUrl)!}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" /> Open link
                                    </a>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap w-24">
                              {sub && (
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full font-medium ${
                                    sub.status === "Approved"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : sub.status === "RevisionRequested"
                                        ? "bg-amber-50 text-amber-700"
                                        : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {sub.status === "RevisionRequested"
                                    ? "Revision"
                                    : sub.status === "Approved"
                                      ? "Approved"
                                      : "Submitted"}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-5 text-right">
                              {sub && activeStageView.canCurrentUserReviewSubmission && activeStageView.stageStatus !== "Locked" && (
                                <div className="flex items-center justify-end gap-2">
                                  <Input
                                    value={subFeedbackMap[sub.id] ?? ""}
                                    onChange={(e) => setSubFeedbackMap((p) => ({ ...p, [sub.id]: e.target.value }))}
                                    placeholder="Feedback"
                                    className="h-8 w-36 text-xs bg-white"
                                  />
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={busy !== null}
                                    onClick={() => void handleReviewSubmission(sub.id, "RevisionRequested")}
                                  >
                                    Revise
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={busy !== null}
                                    onClick={() => void handleReviewSubmission(sub.id, "Approved")}
                                  >
                                    Approve
                                  </Button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Team Marks */}
          {teamItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-semibold text-slate-800">Team Marks</h4>
                <span className="text-xs font-mono text-slate-500">
                  {liveTeamSum} / {teamMaxSum}
                </span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <tbody className="divide-y divide-slate-100">
                    {teamItems.map((it) => {
                      const k = entryKey(activeStageView.stage.id, it.id ?? null, null);
                      return (
                        <tr key={k}>
                          <td className="py-3 px-5 font-medium text-slate-900">{it.title}</td>
                          <td className="py-2.5 px-5 text-right w-40 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <Input
                                type="number"
                                min={0}
                                max={it.maxMarks}
                                step="0.5"
                                disabled={readOnly}
                                value={marksMap[k] ?? ""}
                                onChange={(e) => setMarksMap((p) => ({ ...p, [k]: e.target.value }))}
                                placeholder="—"
                                className="h-8 w-16 text-xs font-mono tabular-nums text-center bg-white disabled:bg-slate-50"
                              />
                              <span className="font-mono text-slate-400 w-8 text-left">/ {it.maxMarks}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Individual Marks */}
          {individualItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[13px] font-semibold text-slate-800">Individual Marks</h4>
                <span className="text-xs font-mono text-slate-500">
                  Max {indMaxSum}
                </span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                        <th className="py-3 px-5 font-semibold whitespace-nowrap">Student</th>
                        {individualItems.map((it) => (
                          <th key={it.id} className="py-3 px-3 font-semibold text-center whitespace-nowrap">
                            {it.title}
                            <span className="block font-mono text-[10px] font-normal text-slate-400">
                              /{it.maxMarks}
                            </span>
                          </th>
                        ))}
                        {teamItems.length > 0 && (
                          <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                            Team
                            <span className="block font-mono text-[10px] font-normal text-slate-400">
                              /{teamMaxSum}
                            </span>
                          </th>
                        )}
                        <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">
                          Total
                          <span className="block font-mono text-[10px] font-normal text-slate-400">
                            /{activeStageView.stage.maxMarks}
                          </span>
                        </th>
                        <th className="py-3 px-5 font-semibold text-center w-16 whitespace-nowrap">Absent</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {workspace.members.map((m) => {
                        const abKey = entryKey(activeStageView.stage.id, "ABSENT", m.userId);
                        const isRowAbsent =
                          Boolean(absentMap[abKey]) ||
                          individualItems.every((it) => absentMap[entryKey(activeStageView.stage.id, it.id ?? null, m.userId)]);

                        const liveIndSum = isRowAbsent
                          ? 0
                          : individualItems.reduce((sum, it) => {
                              const val = marksMap[entryKey(activeStageView.stage.id, it.id ?? null, m.userId)];
                              return sum + (val === "" || val === undefined ? 0 : Number(val) || 0);
                            }, 0);

                        return (
                          <tr key={m.userId} className="hover:bg-slate-50/40">
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              <div className="font-medium text-slate-900">{m.fullName}</div>
                              <div className="font-mono text-[11px] text-slate-400">{m.enrollmentCode || "—"}</div>
                            </td>
                            {individualItems.map((it) => {
                              const k = entryKey(activeStageView.stage.id, it.id ?? null, m.userId);
                              return (
                                <td key={it.id} className="py-2.5 px-3 text-center">
                                  <Input
                                    type="number"
                                    min={0}
                                    max={it.maxMarks}
                                    step="0.5"
                                    disabled={readOnly || isRowAbsent}
                                    value={isRowAbsent ? "" : marksMap[k] ?? ""}
                                    onChange={(e) => setMarksMap((p) => ({ ...p, [k]: e.target.value }))}
                                    placeholder={isRowAbsent ? "AB" : "—"}
                                    className="h-8 w-14 mx-auto text-xs font-mono tabular-nums text-center bg-white disabled:bg-slate-50"
                                  />
                                </td>
                              );
                            })}
                            {teamItems.length > 0 && (
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                                {isRowAbsent ? "—" : liveTeamSum}
                              </td>
                            )}
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                              {isRowAbsent ? "AB" : Math.round((liveTeamSum + liveIndSum) * 100) / 100}
                            </td>
                            <td className="py-3 px-5 text-center">
                              <input
                                type="checkbox"
                                disabled={readOnly}
                                checked={isRowAbsent}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setAbsentMap((p) => {
                                    const next = { ...p, [abKey]: checked };
                                    for (const it of individualItems) {
                                      next[entryKey(activeStageView.stage.id, it.id ?? null, m.userId)] = checked;
                                    }
                                    return next;
                                  });
                                  if (checked) {
                                    setMarksMap((p) => {
                                      const next = { ...p };
                                      for (const it of individualItems) {
                                        next[entryKey(activeStageView.stage.id, it.id ?? null, m.userId)] = "";
                                      }
                                      return next;
                                    });
                                  }
                                }}
                                className="rounded border-slate-300 accent-amber-600 cursor-pointer"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Minimal Action Row */}
          <div className="pt-2 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-400">
                {activeStageView.lastUpdatedByName
                  ? `Updated by ${activeStageView.lastUpdatedByName} · ${formatDate(activeStageView.lastUpdatedAtUtc)}`
                  : ""}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeStageView.canCurrentUserMark && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy !== null}
                      onClick={() => void handleSaveScores(activeStageView, false)}
                      leftIcon={<Save className="w-3.5 h-3.5" />}
                    >
                      {busy === "draft" ? "Saving..." : "Draft"}
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busy !== null}
                      onClick={() => void handleSaveScores(activeStageView, true)}
                      leftIcon={<Send className="w-3.5 h-3.5" />}
                    >
                      {busy === "submit" ? "Submitting..." : "Submit"}
                    </Button>
                  </>
                )}
                {activeStageView.canCurrentUserLock && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={() => void handleLock(activeStageView)}
                    leftIcon={<Lock className="w-3.5 h-3.5" />}
                  >
                    Lock
                  </Button>
                )}
                {activeStageView.canCurrentUserUnlock && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={() => setUnlockOpen((v) => !v)}
                    leftIcon={<Unlock className="w-3.5 h-3.5" />}
                  >
                    Unlock
                  </Button>
                )}
              </div>
            </div>

            {unlockOpen && activeStageView.canCurrentUserUnlock && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-2">
                <Input
                  value={unlockReason}
                  onChange={(e) => setUnlockReason(e.target.value)}
                  placeholder="Reason to unlock"
                  className="h-8 text-xs flex-1 min-w-[200px] bg-white"
                />
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy !== null}
                  onClick={() => void handleUnlock(activeStageView)}
                >
                  Confirm
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
