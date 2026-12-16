"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Upload,
  Download,
  FileCheck2,
  Plus,
  GitCommit,
  Clock,
  Lock,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FolderArchive,
  FileText,
  Presentation,
  Network,
  X,
} from "lucide-react";
import type { ArtifactSlotDto, WeeklyLogDto } from "@/lib/api/types";
import { studentApi } from "@/lib/api/studentApi";
import { dynamicEvalApi, type TeamPhaseStatusDto } from "@/lib/api/dynamicEvalApi";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioEmptyState,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";

function getDeliverableIcon(phase: TeamPhaseStatusDto, isApproved: boolean) {
  if (isApproved) {
    return {
      Icon: FileCheck2,
      boxClass: "bg-emerald-50 text-[#047857]",
    };
  }
  const text = `${phase.deliverableLabel || ""} ${phase.name || ""} ${phase.allowedFileTypes || ""}`.toLowerCase();
  if (text.includes("ppt") || text.includes("presentation") || text.includes("slide")) {
    return {
      Icon: Presentation,
      boxClass: "bg-amber-50 text-amber-600",
    };
  }
  if (text.includes("dfd") || text.includes("er ") || text.includes("diagram") || text.includes("use case")) {
    return {
      Icon: Network,
      boxClass: "bg-indigo-50 text-indigo-600",
    };
  }
  return {
    Icon: FileText,
    boxClass: "bg-rose-50 text-rose-600",
  };
}

export function WorkspaceLogsArtifactsTab({
  logs,
  onRefresh,
  externalLogOpen,
  onExternalLogClose,
}: {
  logs: WeeklyLogDto[];
  artifacts: ArtifactSlotDto[];
  onRefresh: () => void;
  externalLogOpen?: boolean;
  onExternalLogClose?: () => void;
}) {
  const queryClient = useQueryClient();
  const [logOpen, setLogOpen] = useState(false);
  const [savingLog, setSavingLog] = useState(false);
  const [uploadingPhaseId, setUploadingPhaseId] = useState<string | null>(null);

  const phasesQuery = useQuery({
    queryKey: ["student", "dynamic-phases"],
    queryFn: () => dynamicEvalApi.getStudentPhases(),
  });
  const deliverablePhases = (phasesQuery.data || []).filter((p) => p.requiresDeliverable);

  const nextWeek = logs.length > 0 ? Math.max(...logs.map((l) => l.weekNumber)) + 1 : 1;
  const [weekNumber, setWeekNumber] = useState(nextWeek);
  const [accomplishments, setAccomplishments] = useState("");
  const [blockers, setBlockers] = useState("");
  const [hoursLogged, setHoursLogged] = useState(0);
  const [gitCommitCount, setGitCommitCount] = useState(0);

  const isLogOpen = logOpen || Boolean(externalLogOpen);

  const closeLogDrawer = () => {
    setLogOpen(false);
    onExternalLogClose?.();
  };

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accomplishments.trim()) {
      showToast("Please describe your accomplishments for the week.", "warning");
      return;
    }
    setSavingLog(true);
    try {
      await studentApi.submitLog({
        weekNumber: Number(weekNumber) || 1,
        accomplishmentsSummary: accomplishments.trim(),
        blockersSummary: blockers.trim() || undefined,
        hoursLogged: Number(hoursLogged) || 0,
        gitCommitCount: Number(gitCommitCount) || 0,
      });
      showToast(`Week ${weekNumber} log submitted.`, "success");
      setAccomplishments("");
      setBlockers("");
      closeLogDrawer();
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to submit log.", "error");
    } finally {
      setSavingLog(false);
    }
  };

  const handlePhaseUpload = async (phase: TeamPhaseStatusDto, file?: File | null) => {
    if (!file) return;
    setUploadingPhaseId(phase.phaseId);
    try {
      await dynamicEvalApi.submitPhaseDeliverable(phase.phaseId, file);
      showToast(`${phase.deliverableLabel || phase.name} uploaded & sent to Faculty Guide for approval.`, "success");
      await queryClient.invalidateQueries({ queryKey: ["student", "dynamic-phases"] });
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed.", "error");
    } finally {
      setUploadingPhaseId(null);
    }
  };

  const totalHours = logs.reduce((acc, l) => acc + (l.hoursLogged || 0), 0);
  const totalCommits = logs.reduce((acc, l) => acc + (l.gitCommitCount || 0), 0);
  const verifiedLogs = logs.filter((l) => l.isVerified).length;

  return (
    <div className="space-y-6">
      {/* Logbook & Vault Summary Strip */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <StudioCard padding="p-4" className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-xs font-medium text-[#64748B]">Weeks Logged</span>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-[#0F172A]">{logs.length}</p>
          </div>
        </StudioCard>
        <StudioCard padding="p-4" className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-xs font-medium text-[#64748B]">Total Hours</span>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-[#0F172A]">{totalHours}h</p>
          </div>
        </StudioCard>
        <StudioCard padding="p-4" className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <GitCommit className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-xs font-medium text-[#64748B]">Git Commits</span>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-[#0F172A]">{totalCommits}</p>
          </div>
        </StudioCard>
        <StudioCard padding="p-4" className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-xs font-medium text-[#64748B]">Verified Logs</span>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-[#047857]">{verifiedLogs}</p>
          </div>
        </StudioCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
      {/* Left: Weekly Logbook */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekly Logbook
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Record weekly progress, hours, commits, and blockers.
              </p>
            </div>
          </div>
          <StudioButton
            size="sm"
            onClick={() => {
              setWeekNumber(nextWeek);
              setLogOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Log Week
          </StudioButton>
        </div>

        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-[#F1F5F9]/80 px-6 py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
              <BookOpen className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-semibold text-[#0F172A]">No weekly logs yet</h4>
            <p className="mt-1 max-w-xs text-xs text-[#64748B]">
              Keep your guide updated by logging your weekly engineering progress.
            </p>
            <div className="mt-4">
              <StudioButton size="sm" onClick={() => setLogOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Submit Week 1 Log
              </StudioButton>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {[...logs]
              .sort((a, b) => b.weekNumber - a.weekNumber)
              .map((log) => (
                <StudioCard key={log.id} padding="p-4" className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StudioBadge tone="indigo">Week {log.weekNumber}</StudioBadge>
                      <StudioBadge tone={log.isVerified ? "emerald" : "amber"}>
                        {log.isVerified ? "Verified" : "Logged"}
                      </StudioBadge>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {log.hoursLogged}h
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <GitCommit className="h-3 w-3" /> {log.gitCommitCount} commits
                      </span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {log.accomplishmentsSummary}
                  </p>
                  {log.blockersSummary && (
                    <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      <strong>Blockers:</strong> {log.blockersSummary}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-400">
                    Logged {formatShortDate(log.createdAtUtc)} by {log.authorName}
                  </p>
                </StudioCard>
              ))}
          </div>
        )}
      </div>

      {/* Right: Dynamic Deliverables Vault (Configured by HOD/Coordinator) */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
            <FolderArchive className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Deliverable Vault
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              HOD/Coordinator evaluation deliverables • Approved files lock automatically.
            </p>
          </div>
        </div>

        {phasesQuery.isLoading ? (
          <StudioCard padding="p-6" className="text-center text-xs text-slate-500">
            Loading evaluation deliverables...
          </StudioCard>
        ) : deliverablePhases.length === 0 ? (
          <StudioEmptyState
            icon={<FileCheck2 className="h-5 w-5" />}
            title="No deliverables configured yet"
            description="Deliverable slots (e.g., DFD, SRS, ER, Presentation) will appear here once your HOD or Coordinator publishes them for this track."
          />
        ) : (
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-[#F1F5F9] p-3.5">
            {deliverablePhases.map((phase) => {
              const sub = phase.submission;
              const isApproved = sub?.status === "Approved";
              const isRejected = sub?.status === "RevisionRequested";
              const hasFile = Boolean(sub?.fileName);
              const isUploading = uploadingPhaseId === phase.phaseId;

              const barClass = isApproved
                ? "bg-emerald-600"
                : isRejected
                  ? "bg-rose-500"
                  : hasFile
                    ? "bg-amber-500"
                    : "bg-slate-300";
              const { Icon: DocIcon, boxClass: docBoxClass } = getDeliverableIcon(phase, isApproved);

              return (
                <div
                  key={phase.phaseId}
                  className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 pl-5 shadow-sm transition hover:border-slate-300 hover:shadow-md"
                >
                  <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${barClass}`} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${docBoxClass}`}>
                        <DocIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {phase.deliverableLabel || phase.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {phase.name} •{" "}
                          {hasFile
                            ? `${sub?.fileName} (${Math.max(1, Math.round((sub?.fileSizeBytes || 0) / 1024))} KB)`
                            : "No file uploaded yet"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {sub?.status ? (
                        <StudioBadge tone={statusToTone(sub.status)}>
                          {isApproved ? "Approved & Locked" : isRejected ? "Revision Requested" : sub.status}
                        </StudioBadge>
                      ) : (
                        <StudioBadge tone="neutral">Missing</StudioBadge>
                      )}
                    </div>
                  </div>

                  {sub?.reviewerRemarks && (
                    <div
                      className={`flex items-start gap-2 rounded-lg px-2.5 py-2 text-[11px] ${
                        isRejected
                          ? "border border-rose-200 bg-rose-50/70 text-rose-800"
                          : "bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300"
                      }`}
                    >
                      {isRejected && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />}
                      <div>
                        <strong>Guide Feedback:</strong> {sub.reviewerRemarks}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
                    <span className="text-[10px] text-[#64748B]">
                      {sub?.submittedAtUtc && hasFile
                        ? `Uploaded ${formatShortDate(sub.submittedAtUtc)} by ${sub.submittedByName}`
                        : `Allowed: ${(phase.allowedFileTypes || "pdf,ppt,pptx").toUpperCase()}`}
                    </span>
                    <div className="flex items-center gap-2">
                      {hasFile && sub?.id && (
                        <a
                          href={dynamicEvalApi.downloadSubmissionUrl(sub.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </a>
                      )}
                      {isApproved ? (
                        <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700">
                          <Lock className="h-3 w-3" /> Locked by Guide
                        </span>
                      ) : (
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                          <Upload className="h-3.5 w-3.5" />
                          <span>{isUploading ? "Uploading..." : hasFile ? "Replace" : "Upload"}</span>
                          <input
                            type="file"
                            className="sr-only"
                            disabled={isUploading}
                            accept={(phase.allowedFileTypes || "pdf,ppt,pptx")
                              .split(",")
                              .map((ext) => `.${ext.trim().replace(/^\./, "")}`)
                              .join(",")}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              void handlePhaseUpload(phase, f);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Submit Weekly Log Modal */}
      {isLogOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
            onClick={closeLogDrawer}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      Submit Weekly Log
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Log your hours, commits, and accomplishments for your guide.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeLogDrawer}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitLog} className="flex min-h-0 flex-1 flex-col">
                <div className="space-y-5 overflow-y-auto p-6">
                  {/* Weekly Metrics Strip */}
                  <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5">
                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Calendar className="h-3.5 w-3.5 text-[#047857]" />
                        Week #
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={weekNumber}
                        onChange={(e) => setWeekNumber(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Clock className="h-3.5 w-3.5 text-[#047857]" />
                        Hours
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={hoursLogged}
                        onChange={(e) => setHoursLogged(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <GitCommit className="h-3.5 w-3.5 text-[#047857]" />
                        Commits
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={gitCommitCount}
                        onChange={(e) => setGitCommitCount(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                      />
                    </div>
                  </div>

                  {/* Accomplishments */}
                  <div className="space-y-2">
                    <label className="block text-[13px] font-semibold text-slate-800">
                      Accomplishments <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {["Backend API", "Frontend UI", "Database Schema", "Testing", "Documentation"].map(
                        (tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setAccomplishments((prev) =>
                                prev.trim() ? `${prev.trim()}\n• ${tag}: ` : `• ${tag}: `
                              )
                            }
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-[#047857] hover:bg-emerald-50 hover:text-[#047857]"
                          >
                            + {tag}
                          </button>
                        )
                      )}
                    </div>
                    <textarea
                      rows={4}
                      required
                      value={accomplishments}
                      onChange={(e) => setAccomplishments(e.target.value)}
                      placeholder="What did you build, test, or research this week?"
                      className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>

                  {/* Blockers */}
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                      Blockers <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={blockers}
                      onChange={(e) => setBlockers(e.target.value)}
                      placeholder="Any dependencies or issues needing mentor help?"
                      className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-[#F8FAFC] px-6 py-3.5">
                  <StudioButton type="button" variant="secondary" onClick={closeLogDrawer}>
                    Cancel
                  </StudioButton>
                  <StudioButton type="submit" loading={savingLog}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Submit Log
                  </StudioButton>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
    </div>
  );
}
