"use client";

import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  FileCheck2,
  Save,
  Send,
  Calendar,
  Paperclip,
  History,
  CheckCircle2,
  Code2,
  Globe,
  BookOpen,
  X,
  Upload,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioButton,
  StudioErrorBanner,
  StudioSkeleton,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";

export function WorkspaceSubmissionVivaTab() {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleUploadAndAttachPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingPdf(true);
    try {
      const uploaded = await studentApi.uploadArtifactFile("FinalThesis", file);
      await studentApi.attachReportDeliverable({
        reportArtifactId: uploaded.id,
        reportFileName: uploaded.fileName,
        reportFileSizeBytes: uploaded.fileSizeBytes,
        reportSha256Checksum: uploaded.sha256Checksum,
      });
      showToast("Report PDF uploaded and attached.", "success");
      queryClient.invalidateQueries({ queryKey: ["student", "final-submission"] });
      queryClient.invalidateQueries({ queryKey: ["student", "workspace"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not upload Report PDF.", "error");
    } finally {
      setUploadingPdf(false);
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
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* Left 8 Columns: Final Report Submission */}
      <div className="space-y-6 lg:col-span-8">
        {submissionQuery.isError && (
          <StudioErrorBanner
            message="Could not load final report submission details."
            onRetry={() => submissionQuery.refetch()}
          />
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Final Project Report
                </h3>
                <p className="text-xs text-[#64748B]">
                  Complete your report sections, attach your thesis PDF, and submit for final evaluation.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <StudioButton size="sm" variant="secondary" onClick={() => setHistoryOpen(true)}>
                <History className="h-3.5 w-3.5" /> History
              </StudioButton>
              {sub?.status && <StudioBadge tone={statusToTone(sub.status)}>{sub.status}</StudioBadge>}
            </div>
          </div>

          <div className="space-y-6 p-6">
            {sub?.reviewFeedback && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                <strong>Reviewer Feedback:</strong> {sub.reviewFeedback}
              </div>
            )}

            {/* Attached Deliverable Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3 text-xs">
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,.doc,.docx,application/pdf"
                onChange={handleUploadAndAttachPdf}
                className="hidden"
              />
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-2xs ring-1 ${
                    sub?.reportFileName
                      ? "bg-emerald-50 text-[#047857] ring-emerald-200"
                      : "bg-white text-slate-400 ring-slate-200/80"
                  }`}
                >
                  <Paperclip className="h-4 w-4" />
                </div>
                <div>
                  <span className="block font-semibold text-[#0F172A]">Attached Report PDF</span>
                  <span className={sub?.reportFileName ? "font-medium text-[#047857]" : "text-slate-500"}>
                    {sub?.reportFileName || "No report PDF attached yet"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {finalThesisArtifact && !sub?.reportFileName && (
                  <StudioButton
                    size="sm"
                    variant="secondary"
                    loading={saving}
                    onClick={handleAttachFinalThesis}
                  >
                    <Paperclip className="h-3.5 w-3.5" /> Attach from Vault
                  </StudioButton>
                )}
                <StudioButton
                  size="sm"
                  variant={sub?.reportFileName ? "secondary" : "primary"}
                  loading={uploadingPdf}
                  onClick={() => pdfInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {sub?.reportFileName ? "Replace PDF" : "Upload Report PDF"}
                </StudioButton>
              </div>
            </div>

            {/* Section 1: Core Overview */}
            <div className="space-y-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Core Overview
              </h4>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                  Project Title
                </label>
                <input
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setDraft((p) => ({ ...p, projectTitle: e.target.value }))}
                  placeholder="Enter final project title..."
                  className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                  Abstract
                </label>
                <textarea
                  rows={4}
                  value={abstract}
                  onChange={(e) => setDraft((p) => ({ ...p, abstract: e.target.value }))}
                  placeholder="Concise summary of problem, solution, and key outcomes..."
                  className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                    Problem Statement
                  </label>
                  <textarea
                    rows={3}
                    value={problemStatement}
                    onChange={(e) => setDraft((p) => ({ ...p, problemStatement: e.target.value }))}
                    placeholder="Core problem addressed..."
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                    Methodology
                  </label>
                  <textarea
                    rows={3}
                    value={methodology}
                    onChange={(e) => setDraft((p) => ({ ...p, methodology: e.target.value }))}
                    placeholder="Architecture, algorithms, or workflow..."
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Implementation & Results */}
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Technical Writeup
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                    Implementation Summary
                  </label>
                  <textarea
                    rows={3}
                    value={implementationSummary}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, implementationSummary: e.target.value }))
                    }
                    placeholder="Key modules built and tech stack used..."
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                    Results &amp; Conclusion
                  </label>
                  <textarea
                    rows={3}
                    value={resultsAndConclusion}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, resultsAndConclusion: e.target.value }))
                    }
                    placeholder="Testing metrics, outcomes, and future scope..."
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Links & References */}
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                3. Links &amp; Citations
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                    <Code2 className="h-3.5 w-3.5 text-[#047857]" /> Repository URL
                  </label>
                  <input
                    type="url"
                    value={repositoryUrl}
                    onChange={(e) => setDraft((p) => ({ ...p, repositoryUrl: e.target.value }))}
                    placeholder="https://github.com/..."
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                    <Globe className="h-3.5 w-3.5 text-[#047857]" /> Live Demo URL
                  </label>
                  <input
                    type="url"
                    value={demoUrl}
                    onChange={(e) => setDraft((p) => ({ ...p, demoUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                  <BookOpen className="h-3.5 w-3.5 text-[#047857]" /> References &amp; Citations
                </label>
                <textarea
                  rows={2}
                  value={references}
                  onChange={(e) => setDraft((p) => ({ ...p, references: e.target.value }))}
                  placeholder="IEEE / ACM references..."
                  className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-[#F8FAFC] px-6 py-4">
            <p className="text-xs text-[#64748B]">
              Save as draft anytime before final submission.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <StudioButton variant="secondary" loading={saving} onClick={handleSaveDraft}>
                <Save className="h-3.5 w-3.5" /> Save Draft
              </StudioButton>
              <StudioButton loading={saving} onClick={handleSubmitFinal}>
                <Send className="h-3.5 w-3.5" /> Submit Final Report
              </StudioButton>
            </div>
          </div>
        </div>
      </div>

      {/* Right 4 Columns: Readiness Checklist + Viva & Evaluation */}
      <div className="space-y-5 lg:col-span-4">
        {/* Submission Readiness Checklist */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-[#0F172A]">Submission Checklist</h3>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Verify key sections before submitting for viva.
          </p>
          <div className="mt-4 space-y-2.5 text-xs">
            {[
              { label: "Title & Abstract filled", done: Boolean(projectTitle.trim() && abstract.trim()) },
              {
                label: "Problem & Methodology added",
                done: Boolean(problemStatement.trim() && methodology.trim()),
              },
              {
                label: "Implementation & Results added",
                done: Boolean(implementationSummary.trim() && resultsAndConclusion.trim()),
              },
              {
                label: "Repository or Demo URL added",
                done: Boolean(repositoryUrl.trim() || demoUrl.trim()),
              },
              { label: "Final Report PDF attached", done: Boolean(sub?.reportFileName) },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2.5">
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                ) : (
                  <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300 bg-[#F8FAFC]" />
                )}
                <span className={item.done ? "font-medium text-[#0F172A]" : "text-slate-500"}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Viva & Evaluation Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#047857]">
                <Award className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Viva &amp; Evaluation
              </h3>
            </div>
            {viva?.outcome && <StudioBadge tone={statusToTone(viva.outcome)}>{viva.outcome}</StudioBadge>}
          </div>

          {viva?.schedule && (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#047857]">
                <Calendar className="h-3.5 w-3.5" /> Defense Scheduled
              </div>
              <p className="mt-1 font-medium text-[#0F172A]">
                {formatShortDate(viva.schedule.scheduledDateUtc)}
              </p>
              {viva.schedule.venueOrLink && (
                <p className="mt-0.5 text-[#64748B]">
                  Venue/Link: {viva.schedule.venueOrLink}
                </p>
              )}
            </div>
          )}

          {viva?.isPublished ? (
            <div className="space-y-4">
              {viva.myIndividualScore && (
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#047857]">
                    Your Final Mark
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[#0F172A]">
                    {viva.myIndividualScore.finalComputedStudentMark}
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-slate-600">
                    <span>Module: {viva.myIndividualScore.moduleOwnershipScore}</span>
                    <span>Viva: {viva.myIndividualScore.vivaQaScore}</span>
                    <span>Logs: {viva.myIndividualScore.logDisciplineScore}</span>
                  </div>
                </div>
              )}

              {viva.criteriaScores?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Rubric Breakdown
                  </p>
                  <div className="space-y-1.5">
                    {viva.criteriaScores.map((c) => (
                      <div
                        key={c.criterionCode}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                      >
                        <span className="text-slate-600">{c.title}</span>
                        <span className="font-semibold tabular-nums text-[#0F172A]">
                          {c.awardedMarks}/{c.maxMarks}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viva.teamMembersScores?.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold text-slate-700">Team Member Scores</p>
                  <div className="space-y-1.5">
                    {viva.teamMembersScores.map((ms) => (
                      <div
                        key={ms.studentUserId}
                        className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs"
                      >
                        <span className="text-slate-600">{ms.studentName}</span>
                        <span className="font-semibold tabular-nums text-[#0F172A]">
                          {ms.finalComputedStudentMark}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viva.generalRemarks && (
                <p className="rounded-xl bg-[#F8FAFC] p-3 text-xs text-slate-600">
                  <strong className="text-[#0F172A]">Evaluator Remarks:</strong> {viva.generalRemarks}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
              <p className="font-medium text-slate-700">Results Not Published Yet</p>
              <p className="mt-1 leading-relaxed">
                Evaluation scores, rubric breakdown, and panel remarks will appear here once your viva results are published by the HOD / Coordinator.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Submission Review History Modal */}
      {historyOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
            onClick={() => setHistoryOpen(false)}
          >
            <div
              className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-4">
                <div>
                  <h3 className="text-base font-semibold text-[#0F172A]">
                    Submission Review History
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Past final report submissions and faculty feedback.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3 overflow-y-auto p-6">
                {historyQuery.isLoading ? (
                  <StudioSkeleton className="h-24" />
                ) : (historyQuery.data || []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No review cycles recorded yet.
                  </p>
                ) : (
                  (historyQuery.data || []).map((h) => (
                    <div
                      key={h.id}
                      className="space-y-1.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {h.reviewerName}
                        </span>
                        <StudioBadge tone={statusToTone(h.resultStatus)}>{h.resultStatus}</StudioBadge>
                      </div>
                      <p className="text-xs text-slate-600">{h.feedback}</p>
                      <p className="text-[11px] text-slate-400">{formatShortDate(h.reviewedAtUtc)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
