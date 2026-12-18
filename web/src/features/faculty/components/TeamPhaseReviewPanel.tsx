"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, ExternalLink, Eye, FileText, Lock, Save, Send, SlidersHorizontal, Unlock, XCircle } from "lucide-react";
import { Card, CardContent } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { ReviewPanelSkeleton } from "@/design-system/components/Skeleton";
import {
  evaluationWorkflowApi,
  type TeamEvaluationJourneyDto,
  type TeamStageJourneyDto,
} from "@/lib/api/evaluationWorkflowApi";
import { showToast } from "@/lib/toast";
import { useTeamFormationRealtime } from "@/lib/realtime/useTeamFormationRealtime";

interface TeamMemberLite {
  userId: string;
  fullName: string;
  enrollmentCode?: string;
}

interface TeamPhaseReviewPanelProps {
  teamId: string;
  members?: TeamMemberLite[];
  onlyEvaluatorType?: "FacultyGuide" | "VivaPanel";
  reviewRoleMode?: "guide" | "evaluator" | "all";
  onUpdated?: () => void | Promise<void>;
}

export const TeamPhaseReviewPanel: React.FC<TeamPhaseReviewPanelProps> = ({
  teamId,
  members = [],
  onlyEvaluatorType,
  reviewRoleMode = "all",
  onUpdated,
}) => {
  const [journey, setJourney] = useState<TeamEvaluationJourneyDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [remarksByKey, setRemarksByKey] = useState<Record<string, string>>({});
  const [manualMarksBySubId, setManualMarksBySubId] = useState<Record<string, number>>({});
  const [scoreInputs, setScoreInputs] = useState<Record<string, number>>({});
  const [stageRemarks, setStageRemarks] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [customizingStageId, setCustomizingStageId] = useState<string | null>(null);
  const [overrideDrafts, setOverrideDrafts] = useState<
    Record<string, { isRemoved: boolean; customTitle: string; customMaxMarks: number }>
  >({});
  const [autoRedistribute, setAutoRedistribute] = useState(true);
  const [customizeReason, setCustomizeReason] = useState("");

  const loadJourney = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const data = await evaluationWorkflowApi.getTeamJourney(teamId);
      setJourney(data);
      const initScores: Record<string, number> = {};
      for (const st of data.stages) {
        for (const rec of st.evaluationRecords) {
          const key = `${st.stageConfigId}:${rec.rubricCriterionId || "STAGE"}:${rec.studentUserId || "TEAM"}`;
          initScores[key] = rec.score;
        }
      }
      setScoreInputs(initScores);
    } catch {
      setJourney(null);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    void loadJourney();
  }, [loadJourney]);

  useTeamFormationRealtime((evt) => {
    if (evt.eventType?.startsWith("Evaluation") && (!evt.teamId || evt.teamId === teamId)) {
      void loadJourney(true);
      void onUpdated?.();
    }
  });

  const handleReviewSubmission = async (
    submissionId: string,
    decision: "Approve" | "RequestChanges" | "Reject",
    awardedMarks?: number
  ) => {
    const note = (remarksByKey[submissionId] || "").trim();
    if (decision !== "Approve" && !note) {
      showToast("Please enter feedback remarks before requesting changes or rejecting.", "error");
      return;
    }
    try {
      setBusyKey(submissionId);
      const res = await evaluationWorkflowApi.reviewSubmission(
        submissionId,
        decision,
        note || undefined,
        decision === "Approve" ? awardedMarks : undefined
      );
      showToast(
        decision === "Approve"
          ? `Approved! ${res.awardedMarks > 0 ? `(${res.awardedMarks} marks awarded)` : ""}`
          : `Submission marked as ${decision}.`,
        "success"
      );
      await loadJourney(true);
      await onUpdated?.();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not review submission.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewArtifactSelection = async (
    selectionId: string,
    decision: "Approve" | "RequestChanges" | "Reject"
  ) => {
    const note = (remarksByKey[selectionId] || "").trim();
    if (decision !== "Approve" && !note) {
      showToast("Feedback remarks are required.", "error");
      return;
    }
    try {
      setBusyKey(selectionId);
      await evaluationWorkflowApi.reviewArtifactSelection(selectionId, decision, note || undefined);
      showToast(`Artifact selection ${decision}.`, "success");
      await loadJourney(true);
      await onUpdated?.();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not review artifact selection.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewAdjustment = async (
    adjustmentId: string,
    decision: "Approve" | "Recommend" | "RequestChanges" | "Reject"
  ) => {
    const note = (remarksByKey[adjustmentId] || "").trim();
    if ((decision === "RequestChanges" || decision === "Reject") && !note) {
      showToast("Feedback remarks are required.", "error");
      return;
    }
    try {
      setBusyKey(adjustmentId);
      await evaluationWorkflowApi.reviewAdjustmentRequest(adjustmentId, decision, note || undefined);
      showToast(`Adjustment request updated (${decision}).`, "success");
      await loadJourney(true);
      await onUpdated?.();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not review adjustment request.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitScores = async (stage: TeamStageJourneyDto, finalize: boolean) => {
    const entries: { rubricCriterionId?: string | null; studentUserId?: string | null; score: number }[] = [];
    for (const crit of stage.rubricCriteria) {
      if (!crit.id) continue;
      if (crit.scoringType === "Individual") {
        const effectiveMembers = members.length > 0 ? members : (journey?.members || []);
        for (const m of effectiveMembers) {
          const key = `${stage.stageConfigId}:${crit.id}:${m.userId}`;
          entries.push({
            rubricCriterionId: crit.id,
            studentUserId: m.userId,
            score: Number(scoreInputs[key] ?? 0),
          });
        }
      } else {
        const key = `${stage.stageConfigId}:${crit.id}:TEAM`;
        entries.push({
          rubricCriterionId: crit.id,
          studentUserId: null,
          score: Number(scoreInputs[key] ?? 0),
        });
      }
    }

    try {
      setBusyKey(stage.stageConfigId);
      await evaluationWorkflowApi.evaluateStage(teamId, stage.stageConfigId, {
        scores: entries,
        remarks: stageRemarks[stage.stageConfigId] || undefined,
        finalize,
        publish: false,
      });
      showToast(finalize ? "Evaluation finalized." : "Draft marks saved.", "success");
      await loadJourney(true);
      await onUpdated?.();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not save evaluation marks.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const openCustomizeMode = (stage: TeamStageJourneyDto) => {
    if (customizingStageId === stage.stageConfigId) {
      setCustomizingStageId(null);
      return;
    }
    const init: Record<string, { isRemoved: boolean; customTitle: string; customMaxMarks: number }> = {};
    for (const r of stage.requirements) {
      if (!r.requirement.id || r.requirement.flexibleGroupId) continue;
      init[r.requirement.id] = {
        isRemoved: Boolean(r.isRemovedForTeam),
        customTitle: r.requirement.title,
        customMaxMarks: r.requirement.maxMarks,
      };
    }
    setOverrideDrafts(init);
    setCustomizeReason("");
    setCustomizingStageId(stage.stageConfigId);
  };

  const handleSaveCustomization = async (stage: TeamStageJourneyDto) => {
    try {
      setBusyKey(`custom-${stage.stageConfigId}`);
      const overrides = Object.entries(overrideDrafts).map(([requirementId, val]) => ({
        requirementId,
        isRemoved: val.isRemoved,
        customTitle: val.customTitle,
        customMaxMarks: val.customMaxMarks,
      }));
      await evaluationWorkflowApi.customizeStageRequirements(teamId, stage.stageConfigId, {
        overrides,
        autoRedistribute,
        reason: customizeReason.trim() || "Customized for project scope",
      });
      showToast("Team requirements updated and marks balanced.", "success");
      setCustomizingStageId(null);
      await loadJourney(true);
      await onUpdated?.();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not update team requirements.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) {
    return <ReviewPanelSkeleton />;
  }

  if (!journey || journey.stages.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-slate-500 text-center">
          No published evaluation plan is active for this team yet.
        </CardContent>
      </Card>
    );
  }

  const visibleStages = journey.stages.filter((s) => {
    if (onlyEvaluatorType && s.evaluatorType !== onlyEvaluatorType) return false;
    if (statusFilter === "AWAITING_REVIEW") return s.status === "AwaitingReview" || s.status === "ReadyForEvaluation";
    if (statusFilter === "COMPLETED") return s.status === "Completed" || s.status === "Evaluated";
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Evaluation Review Workspace — {journey.teamCode}
          </h3>
          <p className="text-xs text-slate-500">
            Total Earned: <strong>{journey.provisionalMarksEarned}</strong> / {journey.declaredMaxMarks} marks
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
        >
          <option value="ALL">All Stages ({journey.stages.length})</option>
          <option value="AWAITING_REVIEW">Awaiting Review</option>
          <option value="COMPLETED">Completed / Evaluated</option>
        </select>
      </div>

      {visibleStages.map((stage) => {
        const stdReqs = stage.requirements.filter((r) => !r.requirement.flexibleGroupId);
        const approvedReqCount = stdReqs.filter((r) => r.submission?.status === "Approved" || r.submission?.status === "Exempted").length;
        const marksPct = stage.originalMaxMarks > 0 ? Math.min(100, Math.round((stage.finalMarks / stage.originalMaxMarks) * 100)) : 0;
        return (
        <Card key={stage.stageConfigId} className="border-slate-200 bg-white shadow-xs overflow-hidden">
          <CardContent className="p-5 space-y-4">
            <div className="space-y-3 border-b border-slate-100 pb-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {stage.isUnlocked ? (
                    <Unlock className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Lock className="w-4 h-4 text-amber-600" />
                  )}
                  <h4 className="text-base font-bold text-slate-900">
                    Stage {stage.orderIndex}: {stage.title}
                  </h4>
                  <Badge
                    variant={
                      stage.status === "Completed" || stage.status === "Evaluated"
                        ? "success"
                        : stage.status === "AwaitingReview" || stage.status === "ReadyForEvaluation"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {stage.status.replace(/([a-z])([A-Z])/g, "$1 $2")}
                  </Badge>
                </div>
                <div className="flex items-center gap-3">
                  {stdReqs.length > 0 && (
                    <Button variant="secondary" size="sm" onClick={() => openCustomizeMode(stage)}>
                      <SlidersHorizontal className="w-3.5 h-3.5 mr-1" />
                      {customizingStageId === stage.stageConfigId ? "Close Customize" : "Customize for Team"}
                    </Button>
                  )}
                  <div className="text-right leading-tight">
                    <div className="text-xs font-bold text-slate-900 tabular-nums">
                      {stage.finalMarks} / {stage.originalMaxMarks} marks
                    </div>
                    {stdReqs.length > 0 && (
                      <div className="text-[10px] font-medium text-slate-500 tabular-nums">
                        {approvedReqCount} of {stdReqs.length} approved
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {stage.originalMaxMarks > 0 && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#059669] to-[#0D9488] transition-all duration-500"
                    style={{ width: `${marksPct}%` }}
                  />
                </div>
              )}
            </div>

            {customizingStageId === stage.stageConfigId && (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">Customize Requirements for {journey.teamCode}</div>
                    <div className="text-slate-600">
                      Remove irrelevant items or rename them. Removed marks can auto-balance across remaining items.
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoRedistribute}
                      onChange={(e) => setAutoRedistribute(e.target.checked)}
                    />
                    Auto-Balance Marks
                  </label>
                </div>

                <div className="space-y-2">
                  {stage.requirements
                    .filter((r) => !r.requirement.flexibleGroupId && r.requirement.id)
                    .map((r) => {
                      const rid = r.requirement.id!;
                      const draft = overrideDrafts[rid] || {
                        isRemoved: false,
                        customTitle: r.requirement.title,
                        customMaxMarks: r.requirement.maxMarks,
                      };
                      const isApproved = r.submission?.status === "Approved";
                      return (
                        <div key={rid} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200">
                          <div className="col-span-2 flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              disabled={isApproved}
                              checked={!draft.isRemoved}
                              onChange={(e) =>
                                setOverrideDrafts((p) => ({
                                  ...p,
                                  [rid]: { ...draft, isRemoved: !e.target.checked },
                                }))
                              }
                            />
                            <span className={draft.isRemoved ? "text-rose-600 font-semibold" : "text-slate-700"}>
                              {draft.isRemoved ? "Removed" : "Active"}
                            </span>
                          </div>
                          <div className="col-span-7">
                            <Input
                              disabled={draft.isRemoved}
                              value={draft.customTitle}
                              onChange={(e) =>
                                setOverrideDrafts((p) => ({
                                  ...p,
                                  [rid]: { ...draft, customTitle: e.target.value },
                                }))
                              }
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="col-span-3 flex items-center gap-1">
                            <Input
                              type="number"
                              disabled={draft.isRemoved || autoRedistribute || isApproved}
                              value={draft.customMaxMarks}
                              onChange={(e) =>
                                setOverrideDrafts((p) => ({
                                  ...p,
                                  [rid]: { ...draft, customMaxMarks: Number(e.target.value) },
                                }))
                              }
                              className="h-8 text-xs text-center"
                            />
                            <span className="text-slate-400">m</span>
                          </div>
                        </div>
                      );
                    })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Input
                    placeholder="Reason (e.g. NoSQL project — ERD removed)"
                    value={customizeReason}
                    onChange={(e) => setCustomizeReason(e.target.value)}
                    className="h-8 text-xs flex-1 min-w-[220px]"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busyKey === `custom-${stage.stageConfigId}`}
                    onClick={() => handleSaveCustomization(stage)}
                  >
                    <Save className="w-3.5 h-3.5 mr-1" /> Save Team Customization
                  </Button>
                </div>
              </div>
            )}

            {!stage.isUnlocked && stage.lockReasons.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <strong>Stage Locked:</strong> {stage.lockReasons.join(" • ")}
              </div>
            )}

            {/* Flexible Artifact Selections & Uploads */}
            {stage.flexibleGroups.map((fg) => {
              const backingReq = stage.requirements.find((r) => r.requirement.flexibleGroupId === fg.group.id)?.requirement;
              return (
                <div key={fg.group.id} className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">{fg.group.name}</span>
                    <Badge variant={fg.isCompleted ? "success" : "warning"}>
                      {fg.approvedCount} / {fg.group.minRequiredSelections} Approved ({fg.earnedMarks}m)
                    </Badge>
                  </div>
                  {fg.selections.map((sel) => (
                    <div key={sel.id} className="p-3 rounded-lg bg-white border border-slate-200 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-slate-900">{sel.artifactLabel}</span>
                          <Badge variant={sel.approvalStatus === "Approved" ? "success" : "neutral"} className="ml-2">
                            Selection: {sel.approvalStatus}
                          </Badge>
                          {sel.submission && (
                            <Badge variant={sel.submission.status === "Approved" ? "success" : "info"} className="ml-2">
                              Upload: {sel.submission.status} ({sel.submission.awardedMarks}m)
                            </Badge>
                          )}
                        </div>
                        {sel.approvalStatus !== "Approved" && (
                          <div className="flex items-center gap-1.5">
                            <Input
                              placeholder="Feedback..."
                              value={remarksByKey[sel.id] || ""}
                              onChange={(e) => setRemarksByKey((p) => ({ ...p, [sel.id]: e.target.value }))}
                              className="h-7 text-xs w-40"
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busyKey === sel.id}
                              onClick={() => handleReviewArtifactSelection(sel.id, "Approve")}
                            >
                              Approve Selection
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busyKey === sel.id}
                              onClick={() => handleReviewArtifactSelection(sel.id, "RequestChanges")}
                            >
                              Changes
                            </Button>
                          </div>
                        )}
                      </div>

                      {sel.submission && sel.submission.status !== "Approved" && backingReq && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-2">
                            {sel.submission.versions[0]?.fileName && (
                              <button
                                type="button"
                                onClick={() => {
                                  const v = sel.submission!.versions[0];
                                  void evaluationWorkflowApi.openSubmissionVersion(v.id, v.fileName).catch((err) => {
                                    showToast(err instanceof Error ? err.message : "Could not open file.", "error");
                                  });
                                }}
                                className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-700 hover:bg-emerald-100 inline-flex items-center gap-1 font-semibold transition"
                              >
                                <Download className="w-3.5 h-3.5" /> {sel.submission.versions[0].fileName}
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Input
                              placeholder="Review remarks..."
                              value={remarksByKey[sel.submission.id] || ""}
                              onChange={(e) => setRemarksByKey((p) => ({ ...p, [sel.submission!.id]: e.target.value }))}
                              className="h-7 text-xs w-44"
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busyKey === sel.submission.id}
                              onClick={() => handleReviewSubmission(sel.submission!.id, "Approve")}
                            >
                              Approve (+{fg.group.marksPerArtifact}m)
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busyKey === sel.submission.id}
                              onClick={() => handleReviewSubmission(sel.submission!.id, "RequestChanges")}
                            >
                              Request Changes
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}

            {/* Standard Requirements (Clean Aligned Rows) */}
            {stdReqs.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="hidden md:grid md:grid-cols-[36px_minmax(0,1fr)_88px_132px_210px] items-center gap-3 bg-slate-50/90 border-b border-slate-200 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <span className="text-center">#</span>
                  <span>Requirement</span>
                  <span className="text-right">Marks</span>
                  <span className="text-center">Status</span>
                  <span className="text-right">File / Link</span>
                </div>
                <div className="divide-y divide-slate-100">
                {stdReqs.map(({ requirement: req, submission: sub, activeAdjustment: adj }, reqIdx) => {
                  const latestVer = sub?.versions?.[0];
                  const isApproved = sub?.status === "Approved" || sub?.status === "Exempted";
                  const isIssue = sub?.status === "ChangesRequested" || sub?.status === "Rejected";
                  const isPending = Boolean(sub && !isApproved);
                  return (
                    <div
                      key={req.id}
                      className={`px-4 py-3 space-y-2.5 text-xs transition ${
                        isApproved
                          ? "bg-emerald-50/35"
                          : isPending
                            ? "bg-amber-50/25"
                            : "bg-white hover:bg-slate-50/60"
                      }`}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-[36px_minmax(0,1fr)_88px_132px_210px] items-center gap-2.5 md:gap-3">
                        <span className="hidden md:block text-center text-xs font-bold tabular-nums text-slate-500">
                          {reqIdx + 1}
                        </span>

                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                              isApproved
                                ? "border-emerald-200 bg-emerald-50 text-[#047857]"
                                : isIssue
                                  ? "border-amber-200 bg-amber-50 text-amber-700"
                                  : isPending
                                    ? "border-sky-200 bg-sky-50 text-sky-700"
                                    : "border-slate-200 bg-slate-50 text-slate-500"
                            }`}
                          >
                            <FileText className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="md:hidden text-[11px] font-bold text-slate-400 tabular-nums">
                                {reqIdx + 1}.
                              </span>
                              <span className="font-semibold text-[13px] text-slate-900 leading-snug">
                                {req.title}
                              </span>
                            </div>
                            {req.description && (
                              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                {req.description}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="md:text-right pl-12 md:pl-0 text-xs font-semibold tabular-nums text-slate-700">
                          {req.maxMarks > 0 ? `${sub?.awardedMarks ?? 0} / ${req.maxMarks}` : "—"}
                        </div>

                        <div className="flex md:justify-center pl-12 md:pl-0">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                              isApproved
                                ? "border-emerald-200 bg-emerald-100/80 text-emerald-800"
                                : sub?.status === "ChangesRequested"
                                  ? "border-amber-200 bg-amber-50 text-amber-800"
                                  : sub?.status === "Rejected"
                                    ? "border-rose-200 bg-rose-50 text-rose-700"
                                    : sub?.status === "Submitted" || sub?.status === "UnderReview"
                                      ? "border-sky-200 bg-sky-50 text-sky-700"
                                      : "border-slate-200 bg-slate-100 text-slate-600"
                            }`}
                          >
                            {isApproved && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                            {(sub?.status || "Not Submitted").replace(/([a-z])([A-Z])/g, "$1 $2")}
                          </span>
                        </div>

                        <div className="flex items-center md:justify-end gap-2 pl-12 md:pl-0 min-w-0">
                          {latestVer?.fileName ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  void evaluationWorkflowApi
                                    .openSubmissionVersion(latestVer.id, latestVer.fileName)
                                    .catch((err) => {
                                      showToast(err instanceof Error ? err.message : "Could not open file.", "error");
                                    });
                                }}
                                title={`Open ${latestVer.fileName}`}
                                className="max-w-[160px] truncate rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] text-emerald-700 hover:bg-emerald-50 inline-flex items-center gap-1.5 font-semibold transition"
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                                <span className="truncate">{latestVer.fileName}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void evaluationWorkflowApi
                                    .openSubmissionVersion(latestVer.id, latestVer.fileName)
                                    .catch((err) => {
                                      showToast(err instanceof Error ? err.message : "Could not open file.", "error");
                                    });
                                }}
                                title="Preview file"
                                aria-label={`Preview ${latestVer.fileName}`}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-500 hover:border-slate-200 hover:bg-white hover:text-slate-900 transition"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </>
                          ) : latestVer?.externalUrl ? (
                            <a
                              href={latestVer.externalUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-700 hover:underline inline-flex items-center gap-1 font-semibold text-[11px]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> Open Link
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400">No file</span>
                          )}
                        </div>
                      </div>

                      {adj && (adj.status === "PendingReview" || adj.status === "UnderReview") && (
                        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                          <div>
                            <strong>{adj.requestType === "NaExemption" ? "N/A Exemption" : "Alternative"} Request:</strong>{" "}
                            {adj.reason} — <em>{adj.justification}</em>
                            {adj.proposedAlternativeTitle && (
                              <div className="mt-0.5 text-slate-700">Proposed: {adj.proposedAlternativeTitle}</div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              placeholder="Remarks..."
                              value={remarksByKey[adj.id] || ""}
                              onChange={(e) => setRemarksByKey((p) => ({ ...p, [adj.id]: e.target.value }))}
                              className="h-7 text-xs w-48"
                            />
                            {adj.requiresAdminApproval ? (
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={busyKey === adj.id}
                                onClick={() => handleReviewAdjustment(adj.id, "Recommend")}
                              >
                                Recommend to HOD/Coordinator
                              </Button>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={busyKey === adj.id}
                                onClick={() => handleReviewAdjustment(adj.id, "Approve")}
                              >
                                Approve Alternative
                              </Button>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busyKey === adj.id}
                              onClick={() => handleReviewAdjustment(adj.id, "Reject")}
                            >
                              Reject
                            </Button>
                          </div>
                        </div>
                      )}

                      {sub && sub.status !== "Approved" && sub.status !== "Exempted" && (() => {
                        const isManualReq = req.evaluationMethod === "ManualMarks";
                        const canActOnReq =
                          reviewRoleMode === "all" ||
                          (reviewRoleMode === "guide" && !isManualReq) ||
                          (reviewRoleMode === "evaluator" && isManualReq);
                        if (!canActOnReq) {
                          return (
                            <div className="pt-2 border-t border-slate-200/80 text-[11px] font-medium text-slate-500">
                              {isManualReq
                                ? "Manual marking is restricted to HOD / Authorized Evaluator."
                                : "Document review & approval is handled by the assigned Faculty Guide."}
                            </div>
                          );
                        }
                        return (
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/80">
                          <Input
                            placeholder="Review feedback (required for changes/reject)..."
                            value={remarksByKey[sub.id] || ""}
                            onChange={(e) => setRemarksByKey((p) => ({ ...p, [sub.id]: e.target.value }))}
                            className="h-9 text-xs flex-1 min-w-[220px] bg-white border-slate-300 text-slate-900 placeholder:text-slate-500"
                          />
                          {req.evaluationMethod === "ManualMarks" && req.maxMarks > 0 && (
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                min={0}
                                max={req.maxMarks}
                                value={manualMarksBySubId[sub.id] ?? req.maxMarks}
                                onChange={(e) =>
                                  setManualMarksBySubId((p) => ({ ...p, [sub.id]: Number(e.target.value) }))
                                }
                                className="h-8 w-20 text-xs text-center"
                              />
                              <span className="text-xs text-slate-500">/ {req.maxMarks}m</span>
                            </div>
                          )}
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busyKey === sub.id}
                            onClick={() =>
                              handleReviewSubmission(
                                sub.id,
                                "Approve",
                                req.evaluationMethod === "ManualMarks"
                                  ? manualMarksBySubId[sub.id] ?? req.maxMarks
                                  : undefined
                              )
                            }
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            Approve{" "}
                            {req.maxMarks > 0
                              ? `(+${
                                  req.evaluationMethod === "ManualMarks"
                                    ? manualMarksBySubId[sub.id] ?? req.maxMarks
                                    : req.maxMarks
                                }m)`
                              : ""}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busyKey === sub.id}
                            onClick={() => handleReviewSubmission(sub.id, "RequestChanges")}
                          >
                            Request Changes
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busyKey === sub.id}
                            onClick={() => handleReviewSubmission(sub.id, "Reject")}
                          >
                            <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                          </Button>
                        </div>
                        );
                      })()}
                    </div>
                  );
                })}
                </div>
              </div>
            )}

            {/* Rubric Scoring (HOD / Evaluator only, not Guide-only mode) */}
            {reviewRoleMode !== "guide" && stage.rubricCriteria.length > 0 && stage.canCurrentUserScore && stage.isUnlocked && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Rubric Assessment
                </h5>
                {stage.rubricCriteria.map((crit) => (
                  <div key={crit.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-slate-800">
                      <span>{crit.title} ({crit.scoringType})</span>
                      <span>Max: {crit.maxMarks}</span>
                    </div>
                    {crit.scoringType === "Individual" ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(members.length > 0 ? members : journey?.members || []).map((m) => {
                          const key = `${stage.stageConfigId}:${crit.id}:${m.userId}`;
                          return (
                            <div key={m.userId} className="flex items-center justify-between gap-2 bg-white p-2 rounded border border-slate-200">
                              <span className="text-xs text-slate-700 truncate">{m.fullName}</span>
                              <Input
                                type="number"
                                min={0}
                                max={crit.maxMarks}
                                value={scoreInputs[key] ?? 0}
                                onChange={(e) => setScoreInputs((p) => ({ ...p, [key]: Number(e.target.value) }))}
                                className="h-7 w-20 text-xs"
                              />
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between bg-white p-2 rounded border border-slate-200">
                        <span className="text-xs text-slate-700">Team Score</span>
                        <Input
                          type="number"
                          min={0}
                          max={crit.maxMarks}
                          value={scoreInputs[`${stage.stageConfigId}:${crit.id}:TEAM`] ?? 0}
                          onChange={(e) =>
                            setScoreInputs((p) => ({
                              ...p,
                              [`${stage.stageConfigId}:${crit.id}:TEAM`]: Number(e.target.value),
                            }))
                          }
                          className="h-7 w-20 text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <Input
                    placeholder="Evaluator comments..."
                    value={stageRemarks[stage.stageConfigId] || ""}
                    onChange={(e) => setStageRemarks((p) => ({ ...p, [stage.stageConfigId]: e.target.value }))}
                    className="h-8 text-xs flex-1"
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyKey === stage.stageConfigId}
                      onClick={() => handleSubmitScores(stage, false)}
                    >
                      <Save className="w-3.5 h-3.5 mr-1" /> Save Draft
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyKey === stage.stageConfigId}
                      onClick={() => handleSubmitScores(stage, true)}
                    >
                      <Send className="w-3.5 h-3.5 mr-1" /> Finalize Marks
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        );
      })}
    </div>
  );
};
