"use client";

import React, { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileCheck2,
  Lock,
  MessageSquare,
  Upload,
} from "lucide-react";
import { dynamicEvalApi, type TeamPhaseStatusDto } from "@/lib/api/dynamicEvalApi";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioCard,
  StudioEmptyState,
  StudioSkeleton,
  formatShortDate,
} from "./StudioPrimitives";

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB backend limit

type BadgeTone = "emerald" | "amber" | "rose" | "sky" | "indigo" | "neutral";

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1900) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatTimeOnly(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1900) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function getFileExtension(fileName?: string | null): string {
  if (!fileName) return "FILE";
  const parts = fileName.split(".");
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : "FILE";
}

function getSubmissionStatus(phase: TeamPhaseStatusDto): {
  label: string;
  tone: BadgeTone;
  canUpload: boolean;
  isDeadlinePassed: boolean;
} {
  if (!phase.requiresDeliverable) {
    return { label: "No Upload Required", tone: "neutral", canUpload: false, isDeadlinePassed: false };
  }
  const sub = phase.submission;
  const start = phase.startDateUtc ? new Date(phase.startDateUtc) : null;
  const isBeforeStart = Boolean(
    start && !Number.isNaN(start.getTime()) && start.getUTCFullYear() >= 1900 && new Date() < start
  );
  const due = phase.dueDateUtc ? new Date(phase.dueDateUtc) : null;
  const isDeadlinePassed = Boolean(
    due && !Number.isNaN(due.getTime()) && due.getUTCFullYear() >= 1900 && new Date() > due
  );

  if (isBeforeStart) {
    return {
      label: `Opens ${formatShortDate(phase.startDateUtc)}`,
      tone: "neutral",
      canUpload: false,
      isDeadlinePassed: false,
    };
  }
  if (sub?.status === "Approved" || phase.isPhaseLocked) {
    return { label: "Submission Closed", tone: "emerald", canUpload: false, isDeadlinePassed };
  }
  if (sub?.status === "RevisionRequested") {
    return { label: "Revision Required", tone: "rose", canUpload: true, isDeadlinePassed };
  }
  if (sub) {
    const submittedAt = new Date(sub.submittedAtUtc);
    const isLate = Boolean(
      due &&
        !Number.isNaN(due.getTime()) &&
        due.getUTCFullYear() >= 1900 &&
        submittedAt > due
    );
    return {
      label: isLate ? "Late Submission" : "Submitted",
      tone: isLate ? "amber" : "sky",
      canUpload: !isDeadlinePassed,
      isDeadlinePassed,
    };
  }
  if (isDeadlinePassed) {
    return { label: "Not Submitted", tone: "rose", canUpload: false, isDeadlinePassed: true };
  }
  return { label: "Submission Open", tone: "amber", canUpload: true, isDeadlinePassed: false };
}

function getEvaluationStatus(
  phase: TeamPhaseStatusDto,
  resultsPublished: boolean
): { label: string; tone: BadgeTone } {
  if (phase.isGraded === false || phase.maxMarks <= 0) {
    return phase.submission?.status === "Approved"
      ? { label: "Approved", tone: "emerald" }
      : { label: "Un-graded", tone: "neutral" };
  }
  if (phase.isPhaseLocked) {
    return resultsPublished
      ? { label: "Evaluated", tone: "emerald" }
      : { label: "Marks Locked", tone: "indigo" };
  }
  if (phase.submission && phase.submission.status !== "RevisionRequested") {
    return { label: "Under Evaluation", tone: "sky" };
  }
  return { label: "Awaiting Evaluation", tone: "neutral" };
}

export function WorkspaceReviewsTab() {
  const queryClient = useQueryClient();
  const [uploadingPhaseId, setUploadingPhaseId] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});
  const [expandedPhaseId, setExpandedPhaseId] = useState<string | null>(null);
  const [openCriteriaMap, setOpenCriteriaMap] = useState<Record<string, boolean>>({});

  const phasesQuery = useQuery({
    queryKey: ["student", "dynamic-phases"],
    queryFn: () => dynamicEvalApi.getStudentPhases(),
  });

  const vivaQuery = useQuery({
    queryKey: ["student", "workspace-evaluation"],
    queryFn: () => studentApi.getEvaluationResult(),
  });

  const phases = phasesQuery.data || [];
  const viva = vivaQuery.data;
  const resultsPublished = Boolean(viva?.isPublished);

  // Auto-expand the first incomplete/active phase once loaded
  useEffect(() => {
    if (phases.length > 0 && expandedPhaseId === null) {
      const firstActive = phases.find(
        (p) =>
          !p.isPhaseLocked &&
          (!p.requiresDeliverable || !p.submission || p.submission.status === "RevisionRequested")
      );
      setExpandedPhaseId(firstActive?.phaseId ?? phases[0].phaseId);
    }
  }, [phases, expandedPhaseId]);

  const handlePhaseFileUpload = async (phase: TeamPhaseStatusDto, file: File) => {
    const allowedExts = phase.allowedFileTypes
      .split(",")
      .map((ext) => ext.trim().toLowerCase().replace(/^\./, ""))
      .filter(Boolean);
    const fileExt = file.name.split(".").pop()?.toLowerCase() || "";

    if (allowedExts.length > 0 && !allowedExts.includes(fileExt)) {
      const msg = `Invalid file type (.${fileExt || "unknown"}). Allowed: ${allowedExts.map((e) => `.${e}`).join(", ")}.`;
      setUploadErrors((prev) => ({ ...prev, [phase.phaseId]: msg }));
      showToast(msg, "error");
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const msg = "File exceeds the 25 MB maximum upload size.";
      setUploadErrors((prev) => ({ ...prev, [phase.phaseId]: msg }));
      showToast(msg, "error");
      return;
    }

    setUploadErrors((prev) => {
      const next = { ...prev };
      delete next[phase.phaseId];
      return next;
    });
    setUploadingPhaseId(phase.phaseId);

    try {
      await dynamicEvalApi.submitPhaseDeliverable(phase.phaseId, file);
      showToast(`${phase.deliverableLabel || phase.name} uploaded successfully.`, "success");
      await queryClient.invalidateQueries({ queryKey: ["student", "dynamic-phases"] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed. Please try again.";
      setUploadErrors((prev) => ({ ...prev, [phase.phaseId]: msg }));
      showToast(msg, "error");
    } finally {
      setUploadingPhaseId(null);
    }
  };

  if (phasesQuery.isLoading) {
    return (
      <div className="space-y-4">
        <StudioSkeleton className="h-24" />
        <StudioSkeleton className="h-32" />
      </div>
    );
  }

  if (phases.length === 0) {
    return (
      <StudioEmptyState
        icon={<FileCheck2 className="h-6 w-6" />}
        title="No review checkpoints configured yet"
        description="Your project coordinator will publish the review schedule and required submissions for this track."
      />
    );
  }

  const deliverablePhases = phases.filter((p) => p.requiresDeliverable);
  const submittedCount = deliverablePhases.filter((p) => Boolean(p.submission)).length;
  const evaluatedCount = phases.filter((p) => p.isPhaseLocked).length;

  const totalAwardedAll = resultsPublished
    ? phases.reduce((sum, p) => sum + p.totalAwarded, 0)
    : 0;
  const totalMaxAll = phases.reduce((sum, p) => sum + p.maxMarks, 0);
  const isPassed = resultsPublished && totalMaxAll > 0 && (totalAwardedAll / totalMaxAll) * 100 >= 40;

  return (
    <div className="space-y-5">
      {/* Top 3-Tile Summary Strip */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        {/* Card 1: Review Progress */}
        <StudioCard padding="p-4" className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="block text-xs font-medium text-[#64748B]">Review Progress</span>
            <p className="text-sm font-bold tabular-nums text-[#0F172A]">
              {deliverablePhases.length > 0
                ? `${submittedCount} of ${deliverablePhases.length} Submitted`
                : "No uploads required"}
            </p>
            <p className="text-[11px] font-medium tabular-nums text-[#64748B]">
              {evaluatedCount} of {phases.length} Evaluated
            </p>
          </div>
          <FileCheck2 className="h-5 w-5 shrink-0 text-[#047857]" />
        </StudioCard>

        {/* Card 2: Viva Schedule */}
        <StudioCard padding="p-4" className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <span className="block text-xs font-medium text-[#64748B]">Viva Schedule</span>
            {viva?.schedule?.scheduledDateUtc ? (
              <>
                <p className="truncate text-sm font-semibold text-[#0F172A]">
                  {formatShortDate(viva.schedule.scheduledDateUtc)}
                  {formatTimeOnly(viva.schedule.scheduledDateUtc)
                    ? ` · ${formatTimeOnly(viva.schedule.scheduledDateUtc)}`
                    : ""}
                </p>
                {viva.schedule.venueOrLink && (
                  <p className="truncate text-[11px] text-[#64748B]">{viva.schedule.venueOrLink}</p>
                )}
              </>
            ) : (
              <p className="text-sm font-semibold text-[#0F172A]">Not scheduled yet</p>
            )}
          </div>
          <Calendar className="h-5 w-5 shrink-0 text-sky-600" />
        </StudioCard>

        {/* Card 3: Overall Marks */}
        <StudioCard padding="p-4" className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="block text-xs font-medium text-[#64748B]">Overall Marks</span>
            {resultsPublished ? (
              <div className="flex items-center gap-2">
                <p className="text-lg font-bold tabular-nums text-[#0F172A]">
                  {totalAwardedAll} / {totalMaxAll}
                </p>
                <StudioBadge tone={isPassed ? "emerald" : "rose"}>
                  {isPassed ? "PASS" : "FAIL"}
                </StudioBadge>
              </div>
            ) : (
              <p className="text-lg font-bold text-[#0F172A]">Pending</p>
            )}
          </div>
          <Award className="h-5 w-5 shrink-0 text-[#047857]" />
        </StudioCard>
      </div>

      {/* Section Header */}
      <div>
        <h3 className="text-sm font-semibold text-[#0F172A]">
          Project Reviews &amp; Submissions
        </h3>
        <p className="text-xs text-[#64748B]">
          Track submission requirements, evaluation criteria, and published review marks.
        </p>
      </div>

      {/* Phase-wise Accordion Cards */}
      <div className="space-y-3">
        {phases.map((phase, idx) => {
          const sub = phase.submission;
          const isExpanded = expandedPhaseId === phase.phaseId;
          const subStatus = getSubmissionStatus(phase);
          const evalStatus = getEvaluationStatus(phase, resultsPublished);
          const isUploading = uploadingPhaseId === phase.phaseId;
          const uploadError = uploadErrors[phase.phaseId];
          const criteriaOpen = Boolean(openCriteriaMap[phase.phaseId]);

          const teamCriteria = phase.criteria.filter((c) => c.scoringType === "Team");
          const individualCriteria = phase.criteria.filter((c) => c.scoringType === "Individual");

          return (
            <StudioCard key={phase.phaseId} padding="p-0" className="overflow-hidden">
              {/* Collapsed Header */}
              <button
                type="button"
                onClick={() => setExpandedPhaseId(isExpanded ? null : phase.phaseId)}
                className="flex w-full flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left transition hover:bg-slate-50/80"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      phase.isPhaseLocked
                        ? "bg-emerald-100 text-[#047857]"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">{phase.name}</p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {phase.evaluatorType === "VivaPanel" ? "Viva Panel" : "Faculty Guide"}
                      {phase.startDateUtc || phase.dueDateUtc
                        ? ` · ${phase.startDateUtc ? formatShortDate(phase.startDateUtc) : "Now"} – ${phase.dueDateUtc ? formatShortDate(phase.dueDateUtc) : "No due date"}`
                        : ""}
                      {phase.isGraded !== false && phase.maxMarks > 0
                        ? ` · Max ${phase.maxMarks} Marks`
                        : " · Un-graded"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {phase.requiresDeliverable && (
                    <StudioBadge tone={subStatus.tone}>{subStatus.label}</StudioBadge>
                  )}
                  <StudioBadge tone={evalStatus.tone}>{evalStatus.label}</StudioBadge>
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  )}
                </div>
              </button>

              {/* Expanded Body (A -> B -> C -> D) */}
              {isExpanded && (
                <div className="space-y-4 border-t border-slate-100 bg-slate-50/40 px-4 sm:px-5 py-4">
                  {/* A. Submission Details */}
                  {phase.requiresDeliverable && (
                    <div className="space-y-2.5">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        A. Submission Details
                      </h4>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <div className="space-y-0.5 text-xs">
                          <p className="font-semibold text-[#0F172A]">
                            {phase.deliverableLabel || "Required Document"}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            Accepted formats:{" "}
                            <span className="font-medium text-slate-700">
                              {phase.allowedFileTypes.toUpperCase()}
                            </span>{" "}
                            (Max 25 MB)
                            {phase.dueDateUtc
                              ? ` · Deadline: ${formatShortDate(phase.dueDateUtc)}`
                              : ""}
                          </p>
                        </div>

                        {!sub && subStatus.canUpload && (
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]">
                            <Upload className="h-3.5 w-3.5" />
                            {isUploading ? "Uploading..." : "Upload Document"}
                            <input
                              type="file"
                              className="hidden"
                              accept={phase.allowedFileTypes
                                .split(",")
                                .map((ext) => `.${ext.trim().replace(/^\./, "")}`)
                                .join(",")}
                              disabled={isUploading}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handlePhaseFileUpload(phase, f);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        )}

                        {!sub && !subStatus.canUpload && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                            <Clock className="h-3.5 w-3.5" />{" "}
                            {subStatus.isDeadlinePassed ? "Submission Closed" : subStatus.label}
                          </span>
                        )}
                      </div>

                      {uploadError && (
                        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{uploadError}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* B. Uploaded Document */}
                  {phase.requiresDeliverable && sub && (
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        B. Uploaded Document
                      </h4>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <div className="min-w-0 space-y-0.5 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold text-[#0F172A]">
                              {sub.fileName}
                            </span>
                            <StudioBadge tone="neutral">
                              {getFileExtension(sub.fileName)}
                            </StudioBadge>
                          </div>
                          <p className="text-[11px] text-[#64748B]">
                            Uploaded {formatDateTime(sub.submittedAtUtc)} by {sub.submittedByName}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={dynamicEvalApi.downloadSubmissionUrl(sub.id)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Download className="h-3.5 w-3.5" /> Download
                          </a>
                          {subStatus.canUpload ? (
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#065F46]">
                              <Upload className="h-3.5 w-3.5" />
                              {isUploading ? "Uploading..." : "Replace File"}
                              <input
                                type="file"
                                className="hidden"
                                accept={phase.allowedFileTypes
                                  .split(",")
                                  .map((ext) => `.${ext.trim().replace(/^\./, "")}`)
                                  .join(",")}
                                disabled={isUploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handlePhaseFileUpload(phase, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857]">
                              <Lock className="h-3.5 w-3.5" /> Locked
                            </span>
                          )}
                        </div>
                      </div>

                      {sub.status === "RevisionRequested" && sub.reviewerRemarks && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                          <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div>
                            <span className="font-semibold">Revision Remarks: </span>
                            {sub.reviewerRemarks}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* C. Evaluation Criteria (Collapsible Read-Only — only for graded stages) */}
                  {phase.isGraded !== false && phase.criteria.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCriteriaMap((prev) => ({
                          ...prev,
                          [phase.phaseId]: !criteriaOpen,
                        }))
                      }
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      <span>Evaluation Criteria ({phase.criteria.length})</span>
                      {criteriaOpen ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                    </button>
                    {criteriaOpen && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100 px-4 py-2 text-xs">
                        {phase.criteria.map((c) => (
                          <div
                            key={c.id || c.orderIndex}
                            className="flex flex-wrap items-center justify-between gap-2 py-2"
                          >
                            <span className="text-slate-700">{c.title}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[11px] text-[#64748B]">
                                {c.scoringType === "Individual"
                                  ? "Individual (Per Student)"
                                  : "Team (Shared)"}
                              </span>
                              <span className="font-semibold tabular-nums text-[#0F172A]">
                                {c.maxMarks} marks
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  )}

                  {/* D. Faculty Feedback and Marks (Only after official publication for graded stages) */}
                  {resultsPublished && phase.isGraded !== false && phase.maxMarks > 0 && (
                    <div className="space-y-3 rounded-xl border border-emerald-200/80 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#047857]">
                          D. Faculty Feedback &amp; Published Marks
                        </h4>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#047857]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Phase Total: {phase.totalAwarded} / {phase.maxMarks}
                        </span>
                      </div>

                      {teamCriteria.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#64748B]">
                            Team-Shared Marks
                          </p>
                          <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 px-3 text-xs">
                            {teamCriteria.map((c) => {
                              const scoreObj = phase.scores.find(
                                (s) => s.criterionId === c.id && !s.studentUserId
                              );
                              return (
                                <div
                                  key={c.id || c.orderIndex}
                                  className="flex items-center justify-between py-2"
                                >
                                  <span className="text-slate-700">{c.title}</span>
                                  <span className="font-semibold tabular-nums text-[#0F172A]">
                                    {scoreObj ? scoreObj.score : 0} / {c.maxMarks}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {individualCriteria.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#64748B]">
                            Your Individual Marks
                          </p>
                          <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 px-3 text-xs">
                            {individualCriteria.map((c) => {
                              const scoreObj = phase.scores.find(
                                (s) => s.criterionId === c.id && Boolean(s.studentUserId)
                              );
                              return (
                                <div
                                  key={c.id || c.orderIndex}
                                  className="flex items-center justify-between py-2"
                                >
                                  <span className="text-slate-700">{c.title}</span>
                                  <span className="font-semibold tabular-nums text-[#0F172A]">
                                    {scoreObj ? scoreObj.score : 0} / {c.maxMarks}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {(sub?.reviewerRemarks || phase.scores.find((s) => s.remarks)?.remarks) && (
                        <div className="flex items-start gap-2 rounded-lg bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                          <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div>
                            <span className="font-semibold">Faculty Feedback: </span>
                            {phase.scores.find((s) => s.remarks)?.remarks || sub?.reviewerRemarks}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </StudioCard>
          );
        })}
      </div>
    </div>
  );
}
