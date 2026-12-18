"use client";

import React, { useState } from "react";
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
  Layers,
  Link2,
  Lock,
  MessageSquare,
  Plus,
  Send,
  Unlock,
  Upload,
} from "lucide-react";
import {
  evaluationWorkflowApi,
  type RequirementStatusDto,
  type TeamStageJourneyDto,
} from "@/lib/api/evaluationWorkflowApi";
import { showToast } from "@/lib/toast";
import { useTeamFormationRealtime } from "@/lib/realtime/useTeamFormationRealtime";
import {
  StudioBadge,
  StudioCard,
  StudioEmptyState,
  StudioSkeleton,
  formatShortDate,
} from "./StudioPrimitives";

type BadgeTone = "emerald" | "amber" | "rose" | "sky" | "indigo" | "neutral";

function stageTone(status: string): BadgeTone {
  switch (status) {
    case "Completed":
    case "Evaluated":
      return "emerald";
    case "AwaitingReview":
    case "ReadyForEvaluation":
      return "sky";
    case "ChangesRequested":
    case "Locked":
      return "rose";
    case "InProgress":
    case "Available":
      return "amber";
    default:
      return "neutral";
  }
}

export function WorkspaceReviewsTab() {
  const queryClient = useQueryClient();
  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>({});
  const [textInputs, setTextInputs] = useState<Record<string, string>>({});

  // Flexible artifact selection state
  const [selectedArtifacts, setSelectedArtifacts] = useState<Record<string, string[]>>({});
  const [customArtifactName, setCustomArtifactName] = useState("");
  const [savingSelectionGroupId, setSavingSelectionGroupId] = useState<string | null>(null);

  // Adjustment (Alternative / N/A) Modal state
  const [adjTarget, setAdjTarget] = useState<{ stageId: string; req: RequirementStatusDto } | null>(null);
  const [adjType, setAdjType] = useState<"AlternativeSubmission" | "NaExemption">("AlternativeSubmission");
  const [adjReason, setAdjReason] = useState("");
  const [adjJustification, setAdjJustification] = useState("");
  const [adjAltTitle, setAdjAltTitle] = useState("");
  const [adjSubmitting, setAdjSubmitting] = useState(false);

  const { data: journey, isLoading, isError, refetch } = useQuery({
    queryKey: ["student", "evaluation-journey"],
    queryFn: () => evaluationWorkflowApi.getStudentJourney(),
  });

  const refreshJourney = async () => {
    await queryClient.invalidateQueries({ queryKey: ["student", "evaluation-journey"] });
  };

  useTeamFormationRealtime((evt) => {
    if (evt.eventType?.startsWith("Evaluation")) {
      void queryClient.invalidateQueries({ queryKey: ["student", "evaluation-journey"] });
    }
  });

  const handleFileUpload = async (requirementId: string, file: File, artifactSelectionId?: string) => {
    try {
      const key = artifactSelectionId ? `${requirementId}:${artifactSelectionId}` : requirementId;
      setUploadingKey(key);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("submissionKind", "File");
      if (artifactSelectionId) fd.append("artifactSelectionId", artifactSelectionId);
      await evaluationWorkflowApi.submitRequirement(requirementId, fd);
      showToast("Submission uploaded for Guide review.", "success");
      await refreshJourney();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Upload failed.", "error");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUrlSubmit = async (requirementId: string) => {
    const url = (urlInputs[requirementId] || "").trim();
    if (!url) {
      showToast("Please enter a valid URL.", "error");
      return;
    }
    try {
      setUploadingKey(requirementId);
      const fd = new FormData();
      fd.append("submissionKind", "Url");
      fd.append("externalUrl", url);
      await evaluationWorkflowApi.submitRequirement(requirementId, fd);
      showToast("URL submitted for review.", "success");
      await refreshJourney();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Submission failed.", "error");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleTextSubmit = async (requirementId: string) => {
    const text = (textInputs[requirementId] || "").trim();
    if (!text) {
      showToast("Please enter your response.", "error");
      return;
    }
    try {
      setUploadingKey(requirementId);
      const fd = new FormData();
      fd.append("submissionKind", "Text");
      fd.append("textContent", text);
      await evaluationWorkflowApi.submitRequirement(requirementId, fd);
      showToast("Response submitted for review.", "success");
      await refreshJourney();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Submission failed.", "error");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSaveArtifactSelections = async (groupId: string, existingKeys: string[]) => {
    const chosen = selectedArtifacts[groupId] ?? existingKeys;
    try {
      setSavingSelectionGroupId(groupId);
      await evaluationWorkflowApi.selectFlexibleArtifacts(
        groupId,
        chosen.map((label) => ({
          artifactKey: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          artifactLabel: label,
          isCustom: false,
        }))
      );
      showToast("Technical artifact selections saved for Guide approval.", "success");
      await refreshJourney();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not save artifact selections.", "error");
    } finally {
      setSavingSelectionGroupId(null);
    }
  };

  const handleCreateAdjustment = async () => {
    if (!adjTarget || !adjReason.trim() || !adjJustification.trim()) {
      showToast("Reason and justification are required.", "error");
      return;
    }
    try {
      setAdjSubmitting(true);
      await evaluationWorkflowApi.createAdjustmentRequest({
        stageConfigId: adjTarget.stageId,
        requirementId: adjTarget.req.requirement.id!,
        requestType: adjType,
        reason: adjReason.trim(),
        justification: adjJustification.trim(),
        proposedAlternativeTitle: adjType === "AlternativeSubmission" ? adjAltTitle.trim() : undefined,
      });
      showToast("Request submitted for review.", "success");
      setAdjTarget(null);
      setAdjReason("");
      setAdjJustification("");
      setAdjAltTitle("");
      await refreshJourney();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not submit adjustment request.", "error");
    } finally {
      setAdjSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <StudioSkeleton className="h-28 w-full" />
        <StudioSkeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <StudioEmptyState
        icon={<AlertCircle className="w-8 h-8 text-rose-500" />}
        title="Unable to load evaluation journey"
        description="Please try refreshing the page."
        action={
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
          >
            Retry
          </button>
        }
      />
    );
  }

  if (!journey || journey.stages.length === 0) {
    return (
      <StudioEmptyState
        icon={<Layers className="w-8 h-8 text-slate-400" />}
        title="Evaluation plan not published yet"
        description="Your HOD or Project Coordinator has not published the evaluation plan for this project window yet."
      />
    );
  }

  const completedStages = journey.stages.filter((s) => s.status === "Completed" || s.status === "Evaluated").length;
  const currentStage =
    journey.stages.find((s) => s.isUnlocked && s.status !== "Completed" && s.status !== "Evaluated") ??
    journey.stages[journey.stages.length - 1];
  const pendingSubs = journey.stages.reduce(
    (acc, st) => acc + st.requirements.filter((r) => !r.submission || r.submission.status === "ChangesRequested").length,
    0
  );
  const awaitingReview = journey.stages.reduce(
    (acc, st) =>
      acc + st.requirements.filter((r) => r.submission?.status === "Submitted" || r.submission?.status === "UnderReview").length,
    0
  );

  return (
    <div className="space-y-5">
      {/* Student Evaluation Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StudioCard className="p-4">
          <div className="text-[11px] font-medium text-slate-500">Published Marks Earned</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {journey.publishedMarksEarned} <span className="text-sm font-normal text-slate-400">/ {journey.declaredMaxMarks}</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {journey.resultsPublished ? "Final results published" : "Unpublished presentation marks hidden"}
          </div>
        </StudioCard>

        <StudioCard className="p-4">
          <div className="text-[11px] font-medium text-slate-500">Current Stage</div>
          <div className="text-sm font-bold text-slate-900 mt-1 truncate">{currentStage?.title || "—"}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {completedStages} of {journey.stages.length} stages completed
          </div>
        </StudioCard>

        <StudioCard className="p-4">
          <div className="text-[11px] font-medium text-slate-500">Pending Submissions</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{pendingSubs}</div>
          <div className="text-[11px] text-slate-400 mt-1">Requires upload or resubmission</div>
        </StudioCard>

        <StudioCard className="p-4">
          <div className="text-[11px] font-medium text-slate-500">Awaiting Guide Review</div>
          <div className="text-2xl font-bold text-sky-600 mt-1">{awaitingReview}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            Deadline: {formatShortDate(currentStage?.submissionDeadlineUtc)}
          </div>
        </StudioCard>
      </div>

      {/* Stage Timeline */}
      <div className="space-y-3">
        {journey.stages.map((stage: TeamStageJourneyDto) => {
          const isOpen = expandedStageId === stage.stageConfigId || (expandedStageId === null && stage.stageConfigId === currentStage?.stageConfigId);
          return (
            <StudioCard key={stage.stageConfigId} className="overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedStageId(isOpen ? "" : stage.stageConfigId)}
                className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      stage.isUnlocked ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {stage.isUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        Stage {stage.orderIndex}: {stage.title}
                      </span>
                      <StudioBadge tone={stageTone(stage.status)}>
                        {stage.status.replace(/([a-z])([A-Z])/g, "$1 $2")}
                      </StudioBadge>
                      <StudioBadge tone="neutral">{stage.stageType}</StudioBadge>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-3">
                      {stage.submissionDeadlineUtc && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Due {formatShortDate(stage.submissionDeadlineUtc)}
                        </span>
                      )}
                      <span>
                        Marks: <strong className="text-slate-700">{stage.finalMarks}</strong> / {stage.originalMaxMarks}
                      </span>
                    </div>
                  </div>
                </div>
                {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
              </button>

              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-4">
                  {/* Exact Locking Reasons */}
                  {!stage.isUnlocked && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        Stage Locked — Requirements Remaining:
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {stage.lockReasons.map((reason, i) => (
                          <li key={i}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {stage.instructions && (
                    <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
                      {stage.instructions}
                    </p>
                  )}

                  {stage.schedule && (
                    <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900 flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Calendar className="w-3.5 h-3.5" />
                        Scheduled: {formatShortDate(stage.schedule.scheduledDateUtc)} ({stage.schedule.timeSlot})
                      </span>
                      <span>Venue / Link: <strong>{stage.schedule.venueOrMeetingLink}</strong></span>
                    </div>
                  )}

                  {/* Flexible Requirement Groups */}
                  {stage.flexibleGroups.map((fg) => {
                    const existingLabels = fg.selections.map((s) => s.artifactLabel);
                    const currentChosen = selectedArtifacts[fg.group.id!] ?? existingLabels;
                    const backingReq = stage.requirements.find((r) => r.requirement.flexibleGroupId === fg.group.id)?.requirement;

                    return (
                      <div key={fg.group.id} className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">{fg.group.name} (Flexible Group)</h4>
                            <p className="text-xs text-slate-600">
                              Select at least {fg.group.minRequiredSelections} artifacts ({fg.group.marksPerArtifact} mark each, max {fg.group.maxMarks} marks).
                              Only Guide-approved relevant artifacts earn marks.
                            </p>
                          </div>
                          <StudioBadge tone={fg.isCompleted ? "emerald" : "amber"}>
                            {fg.approvedCount} / {fg.group.minRequiredSelections} Approved ({fg.earnedMarks}m)
                          </StudioBadge>
                        </div>

                        {stage.isUnlocked && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                              {fg.group.availableOptions.map((opt) => {
                                const checked = currentChosen.includes(opt);
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => {
                                      const next = checked
                                        ? currentChosen.filter((x) => x !== opt)
                                        : [...currentChosen, opt];
                                      setSelectedArtifacts((prev) => ({ ...prev, [fg.group.id!]: next }));
                                    }}
                                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                                      checked
                                        ? "bg-emerald-600 text-white border-emerald-600"
                                        : "bg-white text-slate-700 border-slate-300 hover:border-emerald-400"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>

                            {fg.group.allowCustomArtifacts && (
                              <div className="flex gap-2 items-center pt-1">
                                <input
                                  type="text"
                                  value={customArtifactName}
                                  onChange={(e) => setCustomArtifactName(e.target.value)}
                                  placeholder="Add custom artifact name..."
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white flex-1 max-w-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!customArtifactName.trim()) return;
                                    setSelectedArtifacts((prev) => ({
                                      ...prev,
                                      [fg.group.id!]: [...currentChosen, customArtifactName.trim()],
                                    }));
                                    setCustomArtifactName("");
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                                >
                                  <Plus className="w-3 h-3" /> Add Custom
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={savingSelectionGroupId === fg.group.id}
                              onClick={() => handleSaveArtifactSelections(fg.group.id!, existingLabels)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              {savingSelectionGroupId === fg.group.id ? "Saving..." : "Save Artifact Selection"}
                            </button>
                          </div>
                        )}

                        {/* Upload per selected artifact */}
                        {fg.selections.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-emerald-200/60">
                            {fg.selections.map((sel) => (
                              <div key={sel.id} className="p-2.5 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div>
                                  <span className="font-semibold text-slate-900">{sel.artifactLabel}</span>
                                  <span className="ml-2 text-slate-500">Selection: {sel.approvalStatus}</span>
                                  {sel.submission && (
                                    <span className="ml-2 text-emerald-700 font-medium">
                                      • Upload: {sel.submission.status} ({sel.submission.awardedMarks}m)
                                    </span>
                                  )}
                                  {sel.reviewerRemarks && (
                                    <div className="text-slate-600 mt-0.5">Feedback: {sel.reviewerRemarks}</div>
                                  )}
                                </div>
                                {stage.isUnlocked && backingReq && sel.approvalStatus === "Approved" && sel.submission?.status !== "Approved" && (
                                  <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-slate-800">
                                    <Upload className="w-3.5 h-3.5" />
                                    {uploadingKey === `${backingReq.id}:${sel.id}` ? "Uploading..." : "Upload Artifact"}
                                    <input
                                      type="file"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void handleFileUpload(backingReq.id!, f, sel.id);
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Standard Requirements */}
                  <div className="space-y-2.5">
                    {stage.requirements.map((reqStatus) => {
                      const { requirement: req, submission: sub, activeAdjustment: adj } = reqStatus;
                      const isApproved = sub?.status === "Approved" || sub?.status === "Exempted";
                      return (
                        <div
                          key={req.id}
                          className={`p-3.5 rounded-xl border space-y-2.5 transition ${
                            sub?.status === "Approved"
                              ? "border-emerald-200 bg-emerald-50/25"
                              : sub?.status === "ChangesRequested" || sub?.status === "Rejected"
                                ? "border-amber-200 bg-amber-50/30"
                                : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-slate-900">{req.title}</span>
                                <StudioBadge tone={sub?.status === "Approved" ? "emerald" : sub?.status === "ChangesRequested" ? "rose" : "neutral"}>
                                  {(sub?.status || "Not Submitted").replace(/([a-z])([A-Z])/g, "$1 $2")}
                                </StudioBadge>
                                {req.maxMarks > 0 && (
                                  <span className="text-xs font-semibold text-slate-600">
                                    {sub?.awardedMarks ?? 0} / {req.maxMarks} marks
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Any safe file or photo • {req.isMandatory ? "Mandatory" : "Optional"}
                              </div>
                            </div>

                            {reqStatus.isCustomizedForTeam && (
                              <StudioBadge tone="indigo">Customized for Team</StudioBadge>
                            )}
                          </div>

                          {sub?.reviewerRemarks && (
                            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                              <MessageSquare className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                              <span><strong>Reviewer Feedback:</strong> {sub.reviewerRemarks}</span>
                            </div>
                          )}

                          {adj && (
                            <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900">
                              <strong>{adj.requestType === "NaExemption" ? "N/A Exemption" : "Alternative Request"}:</strong>{" "}
                              {adj.status} — {adj.reason}
                            </div>
                          )}

                          {/* Submission Actions */}
                          {stage.isUnlocked && !isApproved && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {req.allowFileSubmission && (
                                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700">
                                  <Upload className="w-3.5 h-3.5" />
                                  {uploadingKey === req.id ? "Uploading..." : sub ? "Resubmit File" : "Upload File"}
                                  <input
                                    type="file"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) void handleFileUpload(req.id!, f);
                                    }}
                                  />
                                </label>
                              )}

                              {req.allowUrlSubmission && (
                                <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                                  <input
                                    type="url"
                                    placeholder="https://github.com/..."
                                    value={urlInputs[req.id!] || ""}
                                    onChange={(e) => setUrlInputs((p) => ({ ...p, [req.id!]: e.target.value }))}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs flex-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleUrlSubmit(req.id!)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                                  >
                                    <Link2 className="w-3.5 h-3.5" /> Submit URL
                                  </button>
                                </div>
                              )}

                              {req.allowTextSubmission && (
                                <div className="flex items-center gap-1.5 w-full pt-1">
                                  <input
                                    type="text"
                                    placeholder="Enter text response..."
                                    value={textInputs[req.id!] || ""}
                                    onChange={(e) => setTextInputs((p) => ({ ...p, [req.id!]: e.target.value }))}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs flex-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleTextSubmit(req.id!)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                                  >
                                    <Send className="w-3.5 h-3.5" /> Submit Text
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Version History */}
                          {sub && sub.versions.length > 0 && (
                            <div className="rounded-lg border border-slate-200/80 bg-slate-50/90 p-2.5 space-y-1.5">
                              <div className="text-[11px] font-semibold text-slate-600">Submission History</div>
                              {sub.versions.map((v) => (
                                <div key={v.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-700">
                                  <span className="truncate">
                                    v{v.versionNumber} ({v.submissionKind}) — {v.fileName || v.externalUrl || "Text response"} •{" "}
                                    {formatShortDate(v.submittedAtUtc)}
                                  </span>
                                  {v.fileName && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void evaluationWorkflowApi
                                          .openSubmissionVersion(v.id, v.fileName)
                                          .catch((err) => {
                                            showToast(err instanceof Error ? err.message : "Could not open file.", "error");
                                          });
                                      }}
                                      className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 inline-flex items-center gap-1 transition"
                                    >
                                      <Download className="w-3 h-3" /> Open / Download
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Published Rubric Marks */}
                  {stage.evaluationRecords.length > 0 && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1.5">
                      <div className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <Award className="w-4 h-4" /> Published Assessment Marks
                      </div>
                      {stage.evaluationRecords.map((rec) => (
                        <div key={rec.id} className="text-xs text-emerald-900 flex justify-between">
                          <span>{rec.studentName ? `${rec.studentName} (Individual)` : "Team Criterion"} — {rec.evaluatorName}</span>
                          <strong>{rec.score} / {rec.maxMarks}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </StudioCard>
          );
        })}
      </div>

      {/* Alternative / N/A Exemption Modal */}
      {adjTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Applicability Adjustment — {adjTarget.req.requirement.title}
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAdjType("AlternativeSubmission")}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${
                  adjType === "AlternativeSubmission"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Alternative Submission
              </button>
              <button
                type="button"
                onClick={() => setAdjType("NaExemption")}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${
                  adjType === "NaExemption"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                N/A Exemption
              </button>
            </div>
            {adjType === "AlternativeSubmission" && (
              <div>
                <label className="text-xs font-semibold text-slate-700">Proposed Alternative Artifact</label>
                <input
                  type="text"
                  value={adjAltTitle}
                  onChange={(e) => setAdjAltTitle(e.target.value)}
                  placeholder="e.g. ML Pipeline Diagram instead of ERD"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-semibold text-slate-700">Reason</label>
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="e.g. Project uses NoSQL / Vector DB"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Project-Specific Justification</label>
              <textarea
                rows={3}
                value={adjJustification}
                onChange={(e) => setAdjJustification(e.target.value)}
                placeholder="Explain why this requirement is not applicable or why the alternative is equivalent..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={adjSubmitting}
                onClick={handleCreateAdjustment}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
              >
                {adjSubmitting ? "Submitting..." : "Submit Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
