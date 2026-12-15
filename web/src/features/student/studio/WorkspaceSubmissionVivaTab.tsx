"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, FileCheck2, Save, Send, Calendar, Paperclip, History } from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioDrawer,
  StudioErrorBanner,
  StudioSkeleton,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";

export function WorkspaceSubmissionVivaTab() {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const submissionQuery = useQuery({
    queryKey: ["student", "final-submission"],
    queryFn: () => studentApi.getFinalSubmission(),
    retry: false,
  });

  const historyQuery = useQuery({
    queryKey: ["student", "submission-history"],
    queryFn: () => studentApi.getSubmissionHistory(),
    enabled: historyOpen,
  });

  const vivaQuery = useQuery({
    queryKey: ["student", "viva-evaluation"],
    queryFn: () => studentApi.getEvaluationResult(),
    retry: false,
  });

  const workspaceQuery = useQuery({
    queryKey: ["student", "workspace"],
    queryFn: () => studentApi.getWorkspace(),
  });

  const sub = submissionQuery.data;
  const viva = vivaQuery.data;
  const finalThesisArtifact = (workspaceQuery.data?.artifacts || []).find(
    (a) => a.slotType === "FinalThesis" && Boolean(a.fileName || a.storageKey)
  );

  const [draft, setDraft] = useState<{
    projectTitle?: string;
    abstract?: string;
    problemStatement?: string;
    methodology?: string;
    implementationSummary?: string;
    resultsAndConclusion?: string;
    references?: string;
    repositoryUrl?: string;
    demoUrl?: string;
  }>({});

  const projectTitle = draft.projectTitle ?? sub?.projectTitle ?? "";
  const abstract = draft.abstract ?? sub?.abstract ?? "";
  const problemStatement = draft.problemStatement ?? sub?.problemStatement ?? "";
  const methodology = draft.methodology ?? sub?.methodology ?? "";
  const implementationSummary = draft.implementationSummary ?? sub?.implementationSummary ?? "";
  const resultsAndConclusion = draft.resultsAndConclusion ?? sub?.resultsAndConclusion ?? "";
  const references = draft.references ?? sub?.references ?? "";
  const repositoryUrl = draft.repositoryUrl ?? sub?.repositoryUrl ?? "";
  const demoUrl = draft.demoUrl ?? sub?.demoUrl ?? "";

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      await studentApi.saveSubmissionDraft({
        projectTitle: projectTitle.trim(),
        abstract: abstract.trim(),
        problemStatement: problemStatement.trim() || undefined,
        methodology: methodology.trim() || undefined,
        implementationSummary: implementationSummary.trim() || undefined,
        resultsAndConclusion: resultsAndConclusion.trim() || undefined,
        references: references.trim() || undefined,
        repositoryUrl: repositoryUrl.trim() || undefined,
        demoUrl: demoUrl.trim() || undefined,
      });
      showToast("Final report draft saved.", "success");
      queryClient.invalidateQueries({ queryKey: ["student", "final-submission"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save draft.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAttachFinalThesis = async () => {
    if (!finalThesisArtifact) return;
    setSaving(true);
    try {
      await studentApi.attachReportDeliverable({
        reportArtifactId: finalThesisArtifact.id,
        reportFileName: finalThesisArtifact.fileName,
        reportFileSizeBytes: finalThesisArtifact.fileSizeBytes,
        reportSha256Checksum: finalThesisArtifact.sha256Checksum,
      });
      showToast("Attached Final Thesis deliverable from Vault.", "success");
      queryClient.invalidateQueries({ queryKey: ["student", "final-submission"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not attach deliverable.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitFinal = async () => {
    setSaving(true);
    try {
      await studentApi.saveSubmissionDraft({
        projectTitle: projectTitle.trim(),
        abstract: abstract.trim(),
        problemStatement: problemStatement.trim() || undefined,
        methodology: methodology.trim() || undefined,
        implementationSummary: implementationSummary.trim() || undefined,
        resultsAndConclusion: resultsAndConclusion.trim() || undefined,
        references: references.trim() || undefined,
        repositoryUrl: repositoryUrl.trim() || undefined,
        demoUrl: demoUrl.trim() || undefined,
      });
      await studentApi.submitFinalReport({});
      showToast("Final report submitted for evaluation.", "success");
      queryClient.invalidateQueries({ queryKey: ["student", "final-submission"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Final submission failed.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (submissionQuery.isLoading && vivaQuery.isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-3">
        <StudioSkeleton className="h-72 lg:col-span-2" />
        <StudioSkeleton className="h-72" />
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Left 2 Columns: Final Report Submission */}
      <div className="space-y-6 lg:col-span-2">
        {submissionQuery.isError && (
          <StudioErrorBanner
            message="Could not load final report submission details."
            onRetry={() => submissionQuery.refetch()}
          />
        )}

        <StudioCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Final Project Report
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <StudioButton size="sm" variant="ghost" onClick={() => setHistoryOpen(true)}>
                <History className="h-3.5 w-3.5" /> History
              </StudioButton>
              {sub?.status && <StudioBadge tone={statusToTone(sub.status)}>{sub.status}</StudioBadge>}
            </div>
          </div>

          {sub?.reviewFeedback && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <strong>Reviewer Feedback:</strong> {sub.reviewFeedback}
            </div>
          )}

          {/* Attached Deliverable Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <div>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Attached Report PDF:{" "}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {sub?.reportFileName || "None attached yet"}
              </span>
            </div>
            {finalThesisArtifact && (
              <StudioButton
                size="sm"
                variant="secondary"
                loading={saving}
                onClick={handleAttachFinalThesis}
              >
                <Paperclip className="h-3.5 w-3.5" /> Attach Vault FinalThesis
              </StudioButton>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Project Title
              </label>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setDraft((p) => ({ ...p, projectTitle: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Abstract
              </label>
              <textarea
                rows={3}
                value={abstract}
                onChange={(e) => setDraft((p) => ({ ...p, abstract: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Problem Statement
                </label>
                <textarea
                  rows={3}
                  value={problemStatement}
                  onChange={(e) => setDraft((p) => ({ ...p, problemStatement: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Methodology
                </label>
                <textarea
                  rows={3}
                  value={methodology}
                  onChange={(e) => setDraft((p) => ({ ...p, methodology: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Implementation Summary
                </label>
                <textarea
                  rows={3}
                  value={implementationSummary}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, implementationSummary: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Results & Conclusion
                </label>
                <textarea
                  rows={3}
                  value={resultsAndConclusion}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, resultsAndConclusion: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Repository URL
                </label>
                <input
                  type="url"
                  value={repositoryUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, repositoryUrl: e.target.value }))}
                  placeholder="https://github.com/..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Live Demo URL
                </label>
                <input
                  type="url"
                  value={demoUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, demoUrl: e.target.value }))}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155]">
                References & Citations
              </label>
              <textarea
                rows={2}
                value={references}
                onChange={(e) => setDraft((p) => ({ ...p, references: e.target.value }))}
                placeholder="IEEE / ACM references..."
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <StudioButton variant="secondary" loading={saving} onClick={handleSaveDraft}>
              <Save className="h-3.5 w-3.5" /> Save Draft
            </StudioButton>
            <StudioButton loading={saving} onClick={handleSubmitFinal}>
              <Send className="h-3.5 w-3.5" /> Submit Final Report
            </StudioButton>
          </div>
        </StudioCard>
      </div>

      {/* Right Column: Viva Defense & Evaluation */}
      <div className="space-y-6">
        <StudioCard className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Viva & Evaluation
              </h3>
            </div>
            {viva?.outcome && <StudioBadge tone={statusToTone(viva.outcome)}>{viva.outcome}</StudioBadge>}
          </div>

          {viva?.schedule && (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-200">
                <Calendar className="h-3.5 w-3.5" /> Defense Scheduled
              </div>
              <p className="mt-1 text-slate-700 dark:text-slate-300">
                {formatShortDate(viva.schedule.scheduledDateUtc)}
              </p>
              {viva.schedule.venueOrLink && (
                <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                  Venue/Link: {viva.schedule.venueOrLink}
                </p>
              )}
            </div>
          )}

          {viva?.isPublished ? (
            <div className="space-y-4">
              {viva.myIndividualScore && (
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Your Final Mark
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {viva.myIndividualScore.finalComputedStudentMark}
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Module: {viva.myIndividualScore.moduleOwnershipScore}</span>
                    <span>Viva: {viva.myIndividualScore.vivaQaScore}</span>
                    <span>Logs: {viva.myIndividualScore.logDisciplineScore}</span>
                  </div>
                </div>
              )}

              {viva.criteriaScores?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Rubric Breakdown
                  </p>
                  <div className="space-y-1.5">
                    {viva.criteriaScores.map((c) => (
                      <div
                        key={c.criterionCode}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs dark:border-slate-800"
                      >
                        <span className="text-slate-600 dark:text-slate-300">{c.title}</span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {c.awardedMarks}/{c.maxMarks}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viva.teamMembersScores?.length > 0 && (
                <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                  <p className="text-xs font-semibold text-[#334155]">Team Member Scores</p>
                  <div className="space-y-1.5">
                    {viva.teamMembersScores.map((ms) => (
                      <div
                        key={ms.studentUserId}
                        className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-xs"
                      >
                        <span className="text-[#475569]">{ms.studentName}</span>
                        <span className="font-semibold tabular-nums text-[#0F172A]">
                          {ms.finalComputedStudentMark}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viva.generalRemarks && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>Evaluator Remarks:</strong> {viva.generalRemarks}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluation scores and panel remarks will appear here once your viva results are published.
            </p>
          )}
        </StudioCard>
      </div>

      {/* Submission Review History Drawer */}
      <StudioDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Submission Review History"
        subtitle="Past final report submissions and faculty feedback."
      >
        {historyQuery.isLoading ? (
          <StudioSkeleton className="h-24" />
        ) : (historyQuery.data || []).length === 0 ? (
          <p className="text-xs text-slate-500">No review cycles recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {(historyQuery.data || []).map((h) => (
              <StudioCard key={h.id} padding="p-3.5" className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {h.reviewerName}
                  </span>
                  <StudioBadge tone={statusToTone(h.resultStatus)}>{h.resultStatus}</StudioBadge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{h.feedback}</p>
                <p className="text-[10px] text-slate-400">{formatShortDate(h.reviewedAtUtc)}</p>
              </StudioCard>
            ))}
          </div>
        )}
      </StudioDrawer>
    </div>
  );
}
