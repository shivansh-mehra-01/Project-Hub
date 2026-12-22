"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Lock,
  Upload,
} from "lucide-react";
import { evalApi, EvalSubmissionSlotDto } from "@/lib/api/evalApi";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { showToast } from "@/lib/toast";

interface StudentEvaluationsTabProps {
  teamId: string;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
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

export const StudentEvaluationsTab: React.FC<StudentEvaluationsTabProps> = ({ teamId }) => {
  const queryClient = useQueryClient();
  const [filesBySlot, setFilesBySlot] = useState<Record<string, File | null>>({});
  const [urlsBySlot, setUrlsBySlot] = useState<Record<string, string>>({});
  const [notesBySlot, setNotesBySlot] = useState<Record<string, string>>({});
  const [busySlotId, setBusySlotId] = useState<string | null>(null);

  const workspaceQuery = useQuery({
    queryKey: ["eval", "marking-team", teamId],
    queryFn: () => evalApi.getTeamMarkingWorkspace(teamId),
    enabled: Boolean(teamId),
  });

  const data = workspaceQuery.data;

  const handleSubmitSlot = async (stageId: string, slot: EvalSubmissionSlotDto) => {
    const slotKey = slot.id ?? "";
    const file = filesBySlot[slotKey];
    const url = (urlsBySlot[slotKey] ?? "").trim();
    const note = (notesBySlot[slotKey] ?? "").trim();

    if (slot.slotType === "File" && !file) {
      showToast(`Please attach a file for '${slot.label}'.`, "error");
      return;
    }
    if (slot.slotType === "Url" && !url) {
      showToast(`Please paste a valid URL for '${slot.label}'.`, "error");
      return;
    }

    const fd = new FormData();
    if (slot.id) fd.append("slotId", slot.id);
    if (file) fd.append("file", file);
    if (url) fd.append("externalUrl", url);
    if (note) fd.append("studentNote", note);

    setBusySlotId(slotKey);
    try {
      await evalApi.submitForStage(stageId, fd);
      setFilesBySlot((p) => ({ ...p, [slotKey]: null }));
      setUrlsBySlot((p) => ({ ...p, [slotKey]: "" }));
      setNotesBySlot((p) => ({ ...p, [slotKey]: "" }));
      await queryClient.invalidateQueries({ queryKey: ["eval", "marking-team", teamId] });
      showToast(`Submitted '${slot.label}'!`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to submit.", "error");
    } finally {
      setBusySlotId(null);
    }
  };

  if (workspaceQuery.isLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        Loading evaluations &amp; submissions...
      </div>
    );
  }

  if (!data?.plan) {
    return (
      <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-2">
        <Clock className="w-7 h-7 mx-auto text-slate-400" />
        <h3 className="text-sm font-bold text-slate-900">Evaluation Plan Not Published Yet</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Your coordinator or HOD will publish the evaluation stages and dates here.
        </p>
      </div>
    );
  }

  const publishedMarks = data.stages.filter((s) => s.areMarksVisibleToStudent).length;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{data.plan.title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.stages.length} stages · {publishedMarks} of {data.stages.length} marks published
          </p>
        </div>
        <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Published Score
          </div>
          <div className="font-mono tabular-nums text-lg font-bold text-slate-900">
            {data.totalEarnedMarks}{" "}
            <span className="text-xs font-medium text-slate-500">/ {data.totalMaxMarks}</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {data.stages.map((sv, idx) => {
          const st = sv.stage;
          const slots = st.submissionSlots ?? [];
          const isWindowOpen = sv.windowStatus === "Open";

          return (
            <div key={st.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <h4 className="text-sm font-bold text-slate-900">{st.title}</h4>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDate(st.startDateUtc)} → {formatDate(st.dueDateUtc)}
                      </span>
                      <span
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${
                          sv.windowStatus === "Open"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {sv.windowStatus === "Open"
                          ? "Open"
                          : sv.windowStatus === "Upcoming"
                            ? `Opens ${formatDate(st.startDateUtc)}`
                            : "Closed"}
                      </span>
                    </div>
                    {st.instructions && (
                      <p className="text-xs text-slate-600 leading-relaxed pt-1">{st.instructions}</p>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {sv.areMarksVisibleToStudent ? (
                    <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                      <Lock className="w-3.5 h-3.5" />
                      {sv.teamEarnedMarks} / {st.maxMarks}
                    </div>
                  ) : (
                    <div className="font-mono tabular-nums text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                      Max {st.maxMarks}m · Pending
                    </div>
                  )}
                </div>
              </div>

              {/* Per-Slot Submissions */}
              {slots.length > 0 && (
                <div className="divide-y divide-slate-100">
                  {slots.map((slot) => {
                    const slotKey = slot.id ?? "";
                    const sub = sv.submissions.find((x) => x.submissionSlotId === slot.id);
                    const isRevision = sub?.status === "RevisionRequested";
                    const canUpload =
                      sv.stageStatus !== "Locked" &&
                      ((isWindowOpen && (!sub || sub.status === "Pending")) || isRevision);

                    return (
                      <div key={slotKey} className="p-4 sm:px-5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                            {slot.slotType === "Url" ? (
                              <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                            <span>{slot.label}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                              {slot.slotType === "Url" ? "URL" : "FILE"}
                            </span>
                          </div>
                          {sub && (
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                sub.status === "Approved"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : sub.status === "RevisionRequested"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-sky-50 text-sky-700 border-sky-200"
                              }`}
                            >
                              {sub.status === "Approved" ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : sub.status === "RevisionRequested" ? (
                                <AlertCircle className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              {sub.status === "RevisionRequested" ? "Revision Requested" : sub.status}
                            </span>
                          )}
                        </div>

                        {sub && (
                          <div className="space-y-2 pl-5">
                            <div className="flex flex-wrap items-center gap-3 text-xs">
                              {sub.fileName && (
                                <a
                                  href={evalApi.getSubmissionDownloadUrl(sub.id)}
                                  className="inline-flex items-center gap-1.5 font-medium text-emerald-700 hover:underline"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  {sub.fileName}
                                </a>
                              )}
                              {sub.externalUrl && safeExternalUrl(sub.externalUrl) && (
                                <a
                                  href={safeExternalUrl(sub.externalUrl)!}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 font-medium text-indigo-700 hover:underline"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Open Link
                                </a>
                              )}
                              <span className="text-slate-400">
                                Uploaded by {sub.submittedByName || "Team"} on {formatDate(sub.submittedAtUtc)}
                              </span>
                            </div>

                            {sub.reviewFeedback && (
                              <div
                                className={`p-2.5 rounded-lg border text-xs ${
                                  sub.status === "RevisionRequested"
                                    ? "bg-amber-50 border-amber-200 text-amber-900"
                                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
                                }`}
                              >
                                <span className="font-semibold">
                                  Feedback {sub.reviewedByName ? `(${sub.reviewedByName})` : ""}:{" "}
                                </span>
                                {sub.reviewFeedback}
                              </div>
                            )}
                          </div>
                        )}

                        {canUpload && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 pl-5">
                            {slot.slotType === "File" ? (
                              <label className="flex items-center gap-2 h-9 px-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/50 hover:border-emerald-600 cursor-pointer text-xs text-slate-600 flex-1 min-w-[200px]">
                                <Upload className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                                <span className="truncate">
                                  {filesBySlot[slotKey]?.name || "Choose file (PDF / PPT / ZIP)"}
                                </span>
                                <input
                                  type="file"
                                  className="hidden"
                                  onChange={(e) =>
                                    setFilesBySlot((p) => ({
                                      ...p,
                                      [slotKey]: e.target.files?.[0] ?? null,
                                    }))
                                  }
                                />
                              </label>
                            ) : (
                              <Input
                                value={urlsBySlot[slotKey] ?? ""}
                                onChange={(e) =>
                                  setUrlsBySlot((p) => ({ ...p, [slotKey]: e.target.value }))
                                }
                                placeholder="https://github.com/... or live demo URL"
                                className="h-9 text-xs bg-white flex-1 min-w-[200px]"
                              />
                            )}
                            <Input
                              value={notesBySlot[slotKey] ?? ""}
                              onChange={(e) =>
                                setNotesBySlot((p) => ({ ...p, [slotKey]: e.target.value }))
                              }
                              placeholder="Note (optional)"
                              className="h-9 text-xs bg-white w-44"
                            />
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={busySlotId === slotKey}
                              onClick={() => void handleSubmitSlot(st.id, slot)}
                            >
                              {busySlotId === slotKey ? "Uploading..." : sub ? "Update" : "Upload"}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Locked Marks Breakdown */}
              {sv.areMarksVisibleToStudent && sv.scores.length > 0 && (
                <div className="px-4 sm:px-5 py-3.5 bg-slate-50/40 border-t border-slate-100 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Marks Breakdown
                  </div>
                  <div className="space-y-1">
                    {st.items.map((it) => {
                      const match = sv.scores.find((s) => s.itemId === it.id);
                      return (
                        <div key={it.id} className="flex justify-between text-xs text-slate-700">
                          <span>
                            {it.title} <span className="text-slate-400">({it.scope})</span>
                          </span>
                          <span className="font-mono font-semibold">
                            {match?.isAbsent ? "Absent" : `${match?.marks ?? 0} / ${it.maxMarks}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {sv.stageRemarks && (
                    <p className="text-xs text-slate-600 pt-1 border-t border-slate-200/70">
                      <span className="font-semibold text-slate-800">Remarks:</span> {sv.stageRemarks}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
