"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  Plus,
  Clock,
  AlertTriangle,
  Calendar,
  X,
  CheckCircle2,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import type { ArtifactSlotDto, WeeklyLogDto } from "@/lib/api/types";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  formatShortDate,
} from "./StudioPrimitives";

export function WorkspaceLogsArtifactsTab({
  logs,
  onRefresh,
  externalLogOpen,
  onExternalLogClose,
}: {
  logs: WeeklyLogDto[];
  artifacts?: ArtifactSlotDto[];
  onRefresh: () => void;
  externalLogOpen?: boolean;
  onExternalLogClose?: () => void;
}) {
  const [logOpen, setLogOpen] = useState(false);
  const [savingLog, setSavingLog] = useState(false);

  const nextWeek = logs.length > 0 ? Math.max(...logs.map((l) => l.weekNumber)) + 1 : 1;
  const [weekNumber, setWeekNumber] = useState(nextWeek);
  const [accomplishments, setAccomplishments] = useState("");
  const [blockers, setBlockers] = useState("");
  const [hoursLogged, setHoursLogged] = useState(0);

  const isLogOpen = logOpen || Boolean(externalLogOpen);

  useEffect(() => {
    if (isLogOpen) {
      setWeekNumber(nextWeek);
    }
  }, [isLogOpen, nextWeek]);

  const closeLogDrawer = () => {
    setLogOpen(false);
    onExternalLogClose?.();
  };

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accomplishments.trim()) {
      showToast("Please describe this week's accomplishments.", "warning");
      return;
    }
    setSavingLog(true);
    try {
      await studentApi.submitLog({
        weekNumber,
        accomplishmentsSummary: accomplishments.trim(),
        blockersSummary: blockers.trim() || undefined,
        hoursLogged,
        gitCommitCount: 0,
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

  const totalHours = logs.reduce((acc, l) => acc + (l.hoursLogged || 0), 0);
  const verifiedLogs = logs.filter((l) => l.isVerified).length;

  return (
    <div className="space-y-6">
      {/* Weekly Logbook Summary Strip */}
      <div className="grid gap-3.5 sm:grid-cols-3">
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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-xs font-medium text-[#64748B]">Verified Logs</span>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-[#047857]">{verifiedLogs}</p>
          </div>
        </StudioCard>
      </div>

      {/* Weekly Logbook */}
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
                Record weekly progress, hours, and blockers for your Faculty Guide.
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
              Keep your guide updated by logging your weekly progress.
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
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {log.accomplishmentsSummary}
                  </p>
                  {log.blockersSummary && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Blockers: {log.blockersSummary}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">
                    Logged {formatShortDate(log.createdAtUtc)} by {log.authorName}
                  </p>
                </StudioCard>
              ))}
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
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Submit Week {weekNumber} Log
                    </h3>
                    <p className="text-xs text-slate-500">
                      Record your weekly progress for your Faculty Guide.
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
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5">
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
  );
}
