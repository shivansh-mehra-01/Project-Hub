"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, Lock, Save, Send } from "lucide-react";
import { Card, CardContent } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { dynamicEvalApi, TeamPhaseStatusDto } from "@/lib/api/dynamicEvalApi";
import { showToast } from "@/lib/toast";

interface TeamMemberLite {
  userId: string;
  fullName: string;
  enrollmentCode?: string;
}

interface TeamPhaseReviewPanelProps {
  teamId: string;
  members: TeamMemberLite[];
  onlyEvaluatorType?: "FacultyGuide" | "VivaPanel";
}

export const TeamPhaseReviewPanel: React.FC<TeamPhaseReviewPanelProps> = ({
  teamId,
  members,
  onlyEvaluatorType,
}) => {
  const queryClient = useQueryClient();
  const [scoreInputs, setScoreInputs] = useState<Record<string, number>>({});
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [submittingAction, setSubmittingAction] = useState<{ phaseId: string; lock: boolean } | null>(null);
  const [reviewingAction, setReviewingAction] = useState<{ id: string; action: "approve" | "revision" | "unlock" } | null>(null);
  const [revNoteMap, setRevNoteMap] = useState<Record<string, string>>({});

  const phasesQuery = useQuery({
    queryKey: ["team", "dynamic-phases", teamId],
    queryFn: () => dynamicEvalApi.getTeamPhases(teamId).catch(() => [] as TeamPhaseStatusDto[]),
    enabled: Boolean(teamId),
  });

  const phases = phasesQuery.data ?? [];
  const loading = phasesQuery.isLoading;

  useEffect(() => {
    if (!phasesQuery.data) return;
    const initScores: Record<string, number> = {};
    for (const p of phasesQuery.data) {
      for (const s of p.scores) {
        const key = `${p.phaseId}:${s.criterionId}:${s.studentUserId || "TEAM"}`;
        initScores[key] = s.score;
      }
    }
    setScoreInputs(initScores);
  }, [phasesQuery.data]);

  const loadPhases = async () => {
    await queryClient.invalidateQueries({ queryKey: ["team", "dynamic-phases", teamId] });
  };

  const handleReviewSubmission = async (submissionId: string, approve: boolean) => {
    const note = revNoteMap[submissionId]?.trim();
    if (!approve && !note) {
      showToast("Please enter revision remarks before returning.", "error");
      return;
    }
    try {
      setReviewingAction({ id: submissionId, action: approve ? "approve" : "revision" });
      await dynamicEvalApi.reviewSubmission(submissionId, approve, note);
      showToast(approve ? "Submission approved." : "Revision requested.", "success");
      await loadPhases();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not review submission.", "error");
    } finally {
      setReviewingAction(null);
    }
  };

  const handleUnlockSubmission = async (submissionId: string) => {
    try {
      setReviewingAction({ id: submissionId, action: "unlock" });
      await dynamicEvalApi.unlockSubmission(submissionId, "Unlocked by Faculty Guide for re-upload.");
      showToast("Deliverable unlocked. Students can now re-upload.", "success");
      await loadPhases();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not unlock submission.", "error");
    } finally {
      setReviewingAction(null);
    }
  };

  const handleSubmitScores = async (phase: TeamPhaseStatusDto, lockScores: boolean) => {
    const entries: { criterionId: string; studentUserId?: string | null; score: number }[] = [];
    for (const crit of phase.criteria) {
      if (!crit.id) continue;
      if (crit.scoringType === "Individual") {
        for (const m of members) {
          const key = `${phase.phaseId}:${crit.id}:${m.userId}`;
          entries.push({
            criterionId: crit.id,
            studentUserId: m.userId,
            score: Number(scoreInputs[key] ?? 0),
          });
        }
      } else {
        const key = `${phase.phaseId}:${crit.id}:TEAM`;
        entries.push({
          criterionId: crit.id,
          studentUserId: null,
          score: Number(scoreInputs[key] ?? 0),
        });
      }
    }

    try {
      setSubmittingAction({ phaseId: phase.phaseId, lock: lockScores });
      await dynamicEvalApi.submitPhaseScores(teamId, phase.phaseId, {
        scores: entries,
        remarks: remarksMap[phase.phaseId]?.trim(),
        lockScores,
      });
      showToast(lockScores ? "Marks submitted and locked." : "Draft marks saved.", "success");
      await loadPhases();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not save marks.", "error");
    } finally {
      setSubmittingAction(null);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          Loading evaluation phases...
        </CardContent>
      </Card>
    );
  }

  const visiblePhases = onlyEvaluatorType
    ? phases.filter((p) => p.evaluatorType === onlyEvaluatorType)
    : phases;

  if (visiblePhases.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-slate-800">
            Evaluation Plan Not Configured Yet
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {onlyEvaluatorType === "VivaPanel"
              ? "No Viva Panel evaluation stages have been configured for this project window yet."
              : "The HOD or Project Coordinator has not created an evaluation plan for this project window yet. Once stages and rubrics are published, deliverables and grading forms will appear here."}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {visiblePhases.map((phase) => {
        const sub = phase.submission;
        const isGraded = phase.isGraded !== false && phase.maxMarks > 0;
        const startNotReached = Boolean(
          phase.startDateUtc && new Date() < new Date(phase.startDateUtc)
        );
        const fmtDate = (iso?: string | null) =>
          iso
            ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
            : null;
        const windowLabel =
          phase.startDateUtc || phase.dueDateUtc
            ? `${fmtDate(phase.startDateUtc) || "Now"} – ${fmtDate(phase.dueDateUtc) || "No due date"}`
            : null;

        return (
          <Card key={phase.phaseId} className="border-slate-200 bg-white">
            <CardContent className="p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {phase.orderIndex}
                  </span>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">{phase.name}</h4>
                    <p className="text-xs text-slate-500">
                      Evaluator: {phase.evaluatorType === "VivaPanel" ? "Viva Panel" : "Faculty Guide"}
                      {windowLabel ? ` · ${windowLabel}` : ""}
                      {isGraded ? ` · ${phase.maxMarks} Marks` : " · Un-graded (Approval Only)"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!isGraded ? (
                    <Badge variant="neutral" size="sm">Un-graded</Badge>
                  ) : phase.isPhaseLocked ? (
                    <Badge variant="success" size="sm">
                      <Lock className="w-3 h-3 mr-1" />
                      Marks Locked ({phase.totalAwarded}/{phase.maxMarks})
                    </Badge>
                  ) : (
                    <Badge variant="neutral" size="sm">Max: {phase.maxMarks} Marks</Badge>
                  )}
                </div>
              </div>

              {/* Deliverable Review */}
              {phase.requiresDeliverable && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-800">
                        Deliverable: {phase.deliverableLabel || "Document"}
                      </span>
                      {sub ? (
                        <div className="mt-0.5 space-y-1">
                          {sub.fileName && (
                            <p className="text-slate-600">
                              {sub.fileName} · uploaded by {sub.submittedByName}
                            </p>
                          )}
                          {sub.links && sub.links.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              {sub.links.map((l, idx) => (
                                <a
                                  key={l.id || idx}
                                  href={l.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:underline"
                                >
                                  {l.title}: {l.url}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-slate-500 mt-0.5">Not uploaded by students yet.</p>
                      )}
                    </div>
                    {sub && (
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            sub.status === "Approved"
                              ? "success"
                              : sub.status === "RevisionRequested"
                              ? "warning"
                              : "info"
                          }
                          size="sm"
                        >
                          {sub.status}
                        </Badge>
                        {sub.fileName && (
                          <a href={dynamicEvalApi.downloadSubmissionUrl(sub.id)} target="_blank" rel="noreferrer">
                            <Button variant="secondary" size="sm">
                              <Download className="w-3.5 h-3.5 mr-1" />
                              Download
                            </Button>
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {sub && sub.status !== "Approved" && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <Input
                        value={revNoteMap[sub.id] || ""}
                        onChange={(e) => setRevNoteMap((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                        placeholder="Optional approval note or required revision remarks..."
                        className="h-8 text-xs flex-1"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="primary"
                          size="sm"
                          isLoading={reviewingAction?.id === sub.id && reviewingAction.action === "approve"}
                          disabled={reviewingAction?.id === sub.id}
                          onClick={() => void handleReviewSubmission(sub.id, true)}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Approve
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          isLoading={reviewingAction?.id === sub.id && reviewingAction.action === "revision"}
                          disabled={reviewingAction?.id === sub.id}
                          onClick={() => void handleReviewSubmission(sub.id, false)}
                        >
                          Request Revision
                        </Button>
                      </div>
                    </div>
                  )}
                  {sub && sub.status === "Approved" && (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                      <span>Approved &amp; locked — students cannot replace this document.</span>
                      <Button
                        variant="secondary"
                        size="sm"
                        isLoading={reviewingAction?.id === sub.id && reviewingAction.action === "unlock"}
                        disabled={reviewingAction?.id === sub.id}
                        onClick={() => void handleUnlockSubmission(sub.id)}
                      >
                        Unlock for Re-upload
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Scoring Form (only for graded stages) */}
              {!isGraded ? (
                <p className="text-xs text-slate-500">
                  This stage is un-graded (deliverable review &amp; approval only).
                </p>
              ) : startNotReached && phase.canCurrentUserScore ? (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Evaluation window opens on {fmtDate(phase.startDateUtc)}. Scoring will be enabled once the stage starts.
                </p>
              ) : phase.canCurrentUserScore && !phase.isPhaseLocked ? (
                <div className="space-y-3 pt-1">
                  <p className="text-xs font-semibold text-slate-800">Award Marks</p>
                  {phase.criteria.map((crit) => {
                    if (!crit.id) return null;
                    if (crit.scoringType === "Team") {
                      const key = `${phase.phaseId}:${crit.id}:TEAM`;
                      return (
                        <div
                          key={crit.id}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 text-xs"
                        >
                          <div>
                            <p className="font-medium text-slate-900">{crit.title}</p>
                            <p className="text-slate-500">Team Score (Max {crit.maxMarks})</p>
                          </div>
                          <Input
                            type="number"
                            min={0}
                            max={crit.maxMarks}
                            step="0.5"
                            value={scoreInputs[key] ?? ""}
                            onChange={(e) =>
                              setScoreInputs((prev) => ({
                                ...prev,
                                [key]: Math.min(crit.maxMarks, Math.max(0, Number(e.target.value) || 0)),
                              }))
                            }
                            className="w-24 h-8 text-xs text-right font-mono"
                          />
                        </div>
                      );
                    }

                    return (
                      <div
                        key={crit.id}
                        className="p-2.5 rounded-lg border border-slate-200 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-900">{crit.title}</span>
                          <span className="text-slate-500">Individual (Max {crit.maxMarks} each)</span>
                        </div>
                        <div className="space-y-1.5">
                          {members.map((m) => {
                            const key = `${phase.phaseId}:${crit.id}:${m.userId}`;
                            return (
                              <div key={m.userId} className="flex items-center justify-between gap-2">
                                <span className="text-slate-700">
                                  {m.fullName} {m.enrollmentCode ? `(${m.enrollmentCode})` : ""}
                                </span>
                                <Input
                                  type="number"
                                  min={0}
                                  max={crit.maxMarks}
                                  step="0.5"
                                  value={scoreInputs[key] ?? ""}
                                  onChange={(e) =>
                                    setScoreInputs((prev) => ({
                                      ...prev,
                                      [key]: Math.min(crit.maxMarks, Math.max(0, Number(e.target.value) || 0)),
                                    }))
                                  }
                                  className="w-24 h-7 text-xs text-right font-mono"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  <Input
                    value={remarksMap[phase.phaseId] || ""}
                    onChange={(e) => setRemarksMap((prev) => ({ ...prev, [phase.phaseId]: e.target.value }))}
                    placeholder="Evaluator remarks (optional)..."
                    className="h-8 text-xs"
                  />

                  {phase.requiresDeliverable && !phase.submission && !(remarksMap[phase.phaseId] || "").trim() && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                      Deliverable has not been uploaded yet. Upload is required before locking marks (or enter an exception remark above).
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={submittingAction?.phaseId === phase.phaseId && !submittingAction.lock}
                      disabled={submittingAction?.phaseId === phase.phaseId}
                      onClick={() => void handleSubmitScores(phase, false)}
                    >
                      <Save className="w-3.5 h-3.5 mr-1" />
                      Save Draft
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={
                        submittingAction?.phaseId === phase.phaseId ||
                        (phase.requiresDeliverable &&
                          !phase.submission &&
                          !(remarksMap[phase.phaseId] || "").trim())
                      }
                      isLoading={submittingAction?.phaseId === phase.phaseId && submittingAction.lock}
                      onClick={() => void handleSubmitScores(phase, true)}
                    >
                      <Send className="w-3.5 h-3.5 mr-1" />
                      Submit &amp; Lock Marks
                    </Button>
                  </div>
                </div>
              ) : !phase.canCurrentUserScore && !phase.isPhaseLocked ? (
                <p className="text-xs text-slate-400">
                  {phase.evaluatorType === "VivaPanel"
                    ? "Scored by assigned Viva Panel evaluators (not the team's guide)."
                    : "Only the assigned Faculty Guide can score this phase."}
                </p>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
