"use client";

import React, { useState } from "react";
import { BookOpen, Upload, Download, FileCheck2, Plus, GitCommit, Clock } from "lucide-react";
import type { ArtifactSlotDto, ArtifactSlotType, WeeklyLogDto } from "@/lib/api/types";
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

const DEFAULT_SLOTS: ArtifactSlotType[] = [
  "Synopsis",
  "MidTermPPT",
  "PlagiarismReport",
  "FinalThesis",
];

const SLOT_LABELS: Record<ArtifactSlotType, string> = {
  Synopsis: "Project Synopsis",
  MidTermPPT: "Mid-Term Presentation",
  PlagiarismReport: "Plagiarism Report",
  FinalThesis: "Final Thesis / Report",
};

export function WorkspaceLogsArtifactsTab({
  logs,
  artifacts,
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
  const [logOpen, setLogOpen] = useState(false);
  const [savingLog, setSavingLog] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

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

  const handleFileUpload = async (slot: ArtifactSlotType, file?: File | null) => {
    if (!file) return;
    setUploadingSlot(slot);
    try {
      await studentApi.uploadArtifactFile(slot, file);
      showToast(`${SLOT_LABELS[slot]} uploaded.`, "success");
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed.", "error");
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleDownload = async (artifact: ArtifactSlotDto) => {
    if (!artifact.id) return;
    try {
      const blob = await studentApi.downloadArtifactBlob(artifact.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = artifact.fileName || `${artifact.slotType}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Download failed.", "error");
    }
  };

  const slotMap = new Map(artifacts.map((a) => [a.slotType, a]));
  const totalHours = logs.reduce((acc, l) => acc + (l.hoursLogged || 0), 0);
  const totalCommits = logs.reduce((acc, l) => acc + (l.gitCommitCount || 0), 0);
  const verifiedLogs = logs.filter((l) => l.isVerified).length;

  return (
    <div className="space-y-6">
      {/* Logbook & Vault Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-4">
        <StudioCard padding="p-3.5">
          <span className="text-[11px] font-medium text-[#64748B]">Weeks Logged</span>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#0F172A]">{logs.length}</p>
        </StudioCard>
        <StudioCard padding="p-3.5">
          <span className="text-[11px] font-medium text-[#64748B]">Total Hours</span>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#0F172A]">{totalHours}h</p>
        </StudioCard>
        <StudioCard padding="p-3.5">
          <span className="text-[11px] font-medium text-[#64748B]">Git Commits</span>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#0F172A]">{totalCommits}</p>
        </StudioCard>
        <StudioCard padding="p-3.5">
          <span className="text-[11px] font-medium text-[#64748B]">Verified Logs</span>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#047857]">{verifiedLogs}</p>
        </StudioCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
      {/* Left: Weekly Logbook */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Weekly Logbook
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record weekly progress, hours, commits, and blockers.
            </p>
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
          <StudioEmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No weekly logs yet"
            description="Keep your guide updated by logging your weekly engineering progress."
            action={
              <StudioButton size="sm" onClick={() => setLogOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Submit Week 1 Log
              </StudioButton>
            }
          />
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

      {/* Right: Deliverable Artifact Vault */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Deliverable Vault
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload required project documents and track reviewer sign-off.
          </p>
        </div>

        <div className="space-y-3">
          {DEFAULT_SLOTS.map((slot) => {
            const existing = slotMap.get(slot);
            const hasFile = Boolean(existing?.fileName || existing?.storageKey);
            const isUploading = uploadingSlot === slot;

            return (
              <StudioCard key={slot} padding="p-4" className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-500">
                      <FileCheck2 className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {SLOT_LABELS[slot]}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {hasFile
                          ? `${existing?.fileName} • ${Math.max(
                              1,
                              Math.round((existing?.fileSizeBytes || 0) / 1024)
                            )} KB`
                          : "No file uploaded yet"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {existing?.status && (
                      <StudioBadge tone={statusToTone(existing.status)}>
                        {existing.status}
                      </StudioBadge>
                    )}
                  </div>
                </div>

                {existing?.reviewerNote && (
                  <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                    <strong>Note:</strong> {existing.reviewerNote}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
                  <span className="text-[10px] text-[#64748B]">
                    {existing?.uploadedAtUtc
                      ? `Updated ${formatShortDate(existing.uploadedAtUtc)}`
                      : "PDF, PPTX, or DOCX"}
                    {existing?.sha256Checksum
                      ? ` • SHA256: ${existing.sha256Checksum.slice(0, 10)}…`
                      : ""}
                  </span>
                  <div className="flex items-center gap-2">
                    {hasFile && existing?.id && (
                      <StudioButton
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDownload(existing)}
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </StudioButton>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{isUploading ? "Uploading..." : hasFile ? "Replace" : "Upload"}</span>
                      <input
                        type="file"
                        className="sr-only"
                        disabled={isUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          handleFileUpload(slot, file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
              </StudioCard>
            );
          })}
        </div>
      </div>

      {/* Submit Weekly Log Drawer */}
      <StudioDrawer
        open={isLogOpen}
        onClose={closeLogDrawer}
        title="Submit Weekly Log"
        subtitle="Log your hours, commits, and accomplishments."
      >
        <form onSubmit={handleSubmitLog} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Week #
              </label>
              <input
                type="number"
                min={1}
                required
                value={weekNumber}
                onChange={(e) => setWeekNumber(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Hours Logged
              </label>
              <input
                type="number"
                min={0}
                value={hoursLogged}
                onChange={(e) => setHoursLogged(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Git Commits
              </label>
              <input
                type="number"
                min={0}
                value={gitCommitCount}
                onChange={(e) => setGitCommitCount(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Accomplishments *
            </label>
            <textarea
              rows={4}
              required
              value={accomplishments}
              onChange={(e) => setAccomplishments(e.target.value)}
              placeholder="What did you build, test, or research this week?"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Blockers (Optional)
            </label>
            <textarea
              rows={2}
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="Any dependencies or issues needing mentor help?"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <StudioButton type="button" variant="secondary" onClick={closeLogDrawer}>
              Cancel
            </StudioButton>
            <StudioButton type="submit" loading={savingLog}>
              Submit Log
            </StudioButton>
          </div>
        </form>
      </StudioDrawer>
    </div>
    </div>
  );
}
