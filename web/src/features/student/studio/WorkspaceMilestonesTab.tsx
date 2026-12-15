"use client";

import React, { useState } from "react";
import { Flag, Plus, Send, History, ExternalLink, AlertTriangle, Edit3 } from "lucide-react";
import type { MilestoneReviewHistoryDto, ProjectMilestoneDto } from "@/lib/api/types";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioDrawer,
  StudioEmptyState,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";

export function WorkspaceMilestonesTab({
  milestones,
  taskCompletionPct = 0,
  onRefresh,
}: {
  milestones: ProjectMilestoneDto[];
  taskCompletionPct?: number;
  onRefresh: () => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<ProjectMilestoneDto | null>(null);
  const [submitTarget, setSubmitTarget] = useState<ProjectMilestoneDto | null>(null);
  const [historyTarget, setHistoryTarget] = useState<ProjectMilestoneDto | null>(null);
  const [historyItems, setHistoryItems] = useState<MilestoneReviewHistoryDto[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetDateUtc, setTargetDateUtc] = useState("");
  const [requiredPct, setRequiredPct] = useState(0);

  // Submit evidence form
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [notes, setNotes] = useState("");

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !targetDateUtc) {
      showToast("Title and target date are required.", "warning");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        targetDateUtc: new Date(targetDateUtc).toISOString(),
        requiredTaskCompletionPercentage: Number(requiredPct) || 0,
      };
      if (editingMilestone) {
        await studentApi.updateWorkspaceMilestone(editingMilestone.id, payload);
        showToast("Milestone updated.", "success");
      } else {
        await studentApi.createWorkspaceMilestone(payload);
        showToast("Milestone created.", "success");
      }
      setCreateOpen(false);
      setEditingMilestone(null);
      setTitle("");
      setDescription("");
      setTargetDateUtc("");
      setRequiredPct(0);
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save milestone.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    setSaving(true);
    try {
      await studentApi.submitWorkspaceMilestone(submitTarget.id, {
        submissionEvidenceUrl: evidenceUrl.trim(),
        submissionNotes: notes.trim() || undefined,
      });
      showToast("Milestone submitted for faculty review.", "success");
      setSubmitTarget(null);
      setEvidenceUrl("");
      setNotes("");
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Submission failed.", "error");
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (m: ProjectMilestoneDto) => {
    setHistoryTarget(m);
    setLoadingHistory(true);
    try {
      const items = await studentApi.getMilestoneHistory(m.id);
      setHistoryItems(items || []);
    } catch {
      setHistoryItems(m.reviewHistories || []);
    } finally {
      setLoadingHistory(false);
    }
  };

  const approvedCount = milestones.filter((m) => m.status === "Approved").length;
  const inReviewCount = milestones.filter((m) => m.status === "SubmittedForReview").length;
  const overdueCount = milestones.filter((m) => m.isOverdue && m.status !== "Approved").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">Project Milestones</h3>
          <p className="text-xs text-[#64748B]">
            Submit evidence for review and track faculty feedback across each phase.
          </p>
        </div>
        {milestones.length > 0 && (
          <StudioButton
            size="sm"
            onClick={() => {
              setEditingMilestone(null);
              setTitle("");
              setDescription("");
              setTargetDateUtc("");
              setRequiredPct(0);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Add Milestone
          </StudioButton>
        )}
      </div>

      {milestones.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-4">
          <StudioCard padding="p-3.5">
            <span className="text-[11px] font-medium text-[#64748B]">Total Milestones</span>
            <p className="mt-1 text-lg font-bold tabular-nums text-[#0F172A]">{milestones.length}</p>
          </StudioCard>
          <StudioCard padding="p-3.5">
            <span className="text-[11px] font-medium text-[#64748B]">Approved</span>
            <p className="mt-1 text-lg font-bold tabular-nums text-[#047857]">{approvedCount}</p>
          </StudioCard>
          <StudioCard padding="p-3.5">
            <span className="text-[11px] font-medium text-[#64748B]">In Review</span>
            <p className="mt-1 text-lg font-bold tabular-nums text-[#D97706]">{inReviewCount}</p>
          </StudioCard>
          <StudioCard padding="p-3.5">
            <span className="text-[11px] font-medium text-[#64748B]">Overdue</span>
            <p className="mt-1 text-lg font-bold tabular-nums text-[#DC2626]">{overdueCount}</p>
          </StudioCard>
        </div>
      )}

      {milestones.length === 0 ? (
        <StudioEmptyState
          icon={<Flag className="h-5 w-5" />}
          title="No milestones defined"
          description="Create project milestones to align deliverables with your faculty guide."
          action={
            <StudioButton size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Create Milestone
            </StudioButton>
          }
        />
      ) : (
        <div className="space-y-3">
          {milestones.map((m) => (
            <StudioCard key={m.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {m.title}
                    </h4>
                    <StudioBadge tone={statusToTone(m.status)}>{m.status}</StudioBadge>
                    {m.isOverdue && m.status !== "Approved" && (
                      <StudioBadge tone="rose">
                        <AlertTriangle className="h-3 w-3" /> Overdue
                      </StudioBadge>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{m.description}</p>
                </div>

                <div className="flex items-center gap-2">
                  <StudioButton size="sm" variant="ghost" onClick={() => openHistory(m)}>
                    <History className="h-3.5 w-3.5" /> History
                  </StudioButton>
                  {m.status === "Pending" && (
                    <StudioButton
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingMilestone(m);
                        setTitle(m.title);
                        setDescription(m.description);
                        setTargetDateUtc(m.targetDateUtc ? m.targetDateUtc.slice(0, 10) : "");
                        setRequiredPct(m.requiredTaskCompletionPercentage);
                        setCreateOpen(true);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </StudioButton>
                  )}
                  {(m.status === "Pending" || m.status === "RevisionRequested") && (
                    <StudioButton
                      size="sm"
                      onClick={() => {
                        setSubmitTarget(m);
                        setEvidenceUrl(m.submissionEvidenceUrl || "");
                        setNotes("");
                      }}
                    >
                      <Send className="h-3.5 w-3.5" /> Submit
                    </StudioButton>
                  )}
                </div>
              </div>

              {m.reviewFeedback && (
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <strong>Reviewer Feedback:</strong> {m.reviewFeedback}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span>Target: {formatShortDate(m.targetDateUtc)}</span>
                  <span>•</span>
                  <span>Min Task Completion: {m.requiredTaskCompletionPercentage}%</span>
                </div>
                {m.submissionEvidenceUrl && (
                  <a
                    href={m.submissionEvidenceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-500"
                  >
                    Submitted Evidence <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </StudioCard>
          ))}
        </div>
      )}

      {/* Create / Edit Milestone Drawer */}
      <StudioDrawer
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditingMilestone(null);
        }}
        title={editingMilestone ? "Edit Project Milestone" : "Add Project Milestone"}
        subtitle="Define a target date and completion threshold."
      >
        <form onSubmit={handleCreateOrUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Milestone Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Mid-Term Architecture Review"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What will be demonstrated or delivered?"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Target Date *
              </label>
              <input
                type="date"
                required
                value={targetDateUtc}
                onChange={(e) => setTargetDateUtc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Required Tasks %
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={requiredPct}
                onChange={(e) => setRequiredPct(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <StudioButton type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </StudioButton>
            <StudioButton type="submit" loading={saving}>
              {editingMilestone ? "Save Changes" : "Create Milestone"}
            </StudioButton>
          </div>
        </form>
      </StudioDrawer>

      {/* Submit Evidence Drawer */}
      <StudioDrawer
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title={`Submit: ${submitTarget?.title || ""}`}
        subtitle="Attach a link to your demo, PR, or report for faculty review."
      >
        <form onSubmit={handleSubmitEvidence} className="space-y-4">
          {submitTarget && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                taskCompletionPct >= submitTarget.requiredTaskCompletionPercentage
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                  : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]"
              }`}
            >
              Current Sprint Completion: <strong>{Math.round(taskCompletionPct)}%</strong> (Required:{" "}
              <strong>{submitTarget.requiredTaskCompletionPercentage}%</strong>)
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Evidence URL
            </label>
            <input
              type="url"
              value={evidenceUrl}
              onChange={(e) => setEvidenceUrl(e.target.value)}
              placeholder="https://github.com/..."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Submission Notes
            </label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize what was completed..."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <StudioButton type="button" variant="secondary" onClick={() => setSubmitTarget(null)}>
              Cancel
            </StudioButton>
            <StudioButton type="submit" loading={saving}>
              Submit for Review
            </StudioButton>
          </div>
        </form>
      </StudioDrawer>

      {/* Review History Drawer */}
      <StudioDrawer
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title="Milestone Review History"
        subtitle={historyTarget?.title}
      >
        {loadingHistory ? (
          <p className="text-xs text-slate-500">Loading review history...</p>
        ) : historyItems.length === 0 ? (
          <p className="text-xs text-slate-500">No review cycles recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {historyItems.map((h) => (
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
