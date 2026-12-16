"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  GraduationCap,
  ShieldCheck,
  Copy,
  ExternalLink,
  Globe,
  Lock,
  FileText,
  Award,
  Clock,
  ArrowRight,
  CheckCircle2,
  X,
  User,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import { StudioShell } from "./StudioShell";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioErrorBanner,
  StudioSkeleton,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";
import type { StudentAcademicRecordDto } from "@/lib/api/types";

export function StudentPortfolioStudio() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [toggling, setToggling] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<StudentAcademicRecordDto | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["student", "dashboard"],
    queryFn: () => studentApi.getDashboard(),
  });

  const verifiedQuery = useQuery({
    queryKey: ["student", "verified-portfolio"],
    queryFn: () => studentApi.getVerifiedPortfolio(),
  });

  const dashboard = dashboardQuery.data;
  const portfolio = verifiedQuery.data;

  const handleToggleVisibility = async () => {
    if (!portfolio) return;
    setToggling(true);
    try {
      const next = !portfolio.allowPublicPortfolio;
      const res = await studentApi.updatePortfolioVisibility({ allowPublicPortfolio: next });
      showToast(res.message || "Portfolio visibility updated.", "success");
      queryClient.invalidateQueries({ queryKey: ["student", "verified-portfolio"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update visibility.", "error");
    } finally {
      setToggling(false);
    }
  };

  const handleCopyShareUrl = () => {
    if (!portfolio?.publicPortfolioShareUrl) return;
    const url = portfolio.publicPortfolioShareUrl.startsWith("http")
      ? portfolio.publicPortfolioShareUrl
      : `${window.location.origin}${portfolio.publicPortfolioShareUrl}`;
    navigator.clipboard.writeText(url);
    showToast("Public portfolio link copied.", "success");
  };

  return (
    <StudioShell
      studentName={dashboard?.identity.fullName}
      usn={dashboard?.identity.usn}
      sessionName={dashboard?.activeSession?.sessionName}
      allocationState={dashboard?.allocationState}
      unreadNotifications={dashboard?.unreadNotificationsCount}
    >
      {verifiedQuery.isLoading ? (
        <div className="space-y-4">
          <StudioSkeleton className="h-32" />
          <StudioSkeleton className="h-64" />
        </div>
      ) : verifiedQuery.isError ? (
        <StudioErrorBanner
          message="Could not load your verified academic portfolio."
          onRetry={() => verifiedQuery.refetch()}
        />
      ) : (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-[#047857]">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                      Verified Academic Portfolio
                    </h1>
                    <StudioBadge tone={portfolio?.allowPublicPortfolio ? "emerald" : "neutral"}>
                      {portfolio?.allowPublicPortfolio ? (
                        <>
                          <Globe className="h-3 w-3" /> Public Profile
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" /> Private
                        </>
                      )}
                    </StudioBadge>
                  </div>
                  <p className="text-sm text-[#64748B]">
                    {portfolio?.studentName || dashboard?.identity.fullName} •{" "}
                    <span className="font-mono text-xs text-slate-600">
                      {portfolio?.enrollmentNumber || dashboard?.identity.usn}
                    </span>{" "}
                    • {portfolio?.departmentName || "Computer Science & Engineering"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <StudioButton
                  size="sm"
                  variant="secondary"
                  loading={toggling}
                  onClick={handleToggleVisibility}
                >
                  {portfolio?.allowPublicPortfolio ? (
                    <>
                      <Lock className="h-3.5 w-3.5" /> Make Private
                    </>
                  ) : (
                    <>
                      <Globe className="h-3.5 w-3.5" /> Make Public
                    </>
                  )}
                </StudioButton>
                {portfolio?.allowPublicPortfolio && portfolio?.publicPortfolioShareUrl && (
                  <StudioButton size="sm" onClick={handleCopyShareUrl}>
                    <Copy className="h-3.5 w-3.5" /> Copy Share Link
                  </StudioButton>
                )}
              </div>
            </div>
          </div>

          {/* Summary KPI Strip */}
          {(() => {
            const verifiedList = portfolio?.projects || [];
            const pendingList = portfolio?.pendingVerificationProjects || [];
            const avgMark =
              verifiedList.length > 0
                ? Math.round(
                    verifiedList.reduce((acc, r) => acc + (r.finalComputedMark || 0), 0) /
                      verifiedList.length
                  )
                : null;
            return (
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">Verified Projects</p>
                    <p className="text-xl font-bold tabular-nums text-[#0F172A]">
                      {verifiedList.length}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">In-Progress / Pending</p>
                    <p className="text-xl font-bold tabular-nums text-[#0F172A]">
                      {pendingList.length}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#64748B]">Average Final Score</p>
                    <p className="text-xl font-bold tabular-nums text-[#0F172A]">
                      {avgMark !== null ? `${avgMark}%` : "—"}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Verified Projects */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Verified Project Records ({portfolio?.projects.length ?? 0})
              </h2>
            </div>

            {(portfolio?.projects || []).length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                <div className="mx-auto max-w-2xl text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#047857]">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                    No verified projects yet
                  </h3>
                  <p className="mt-1.5 text-sm text-[#64748B]">
                    Once your project evaluation is finalized and verified by your Guide &amp; HOD, your official academic transcript and verification hash will appear here.
                  </p>
                </div>

                {/* 3-Step Roadmap */}
                <div className="mt-7 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-xs font-bold text-[#047857]">
                      1
                    </span>
                    <p className="mt-2.5 text-[13px] font-semibold text-[#0F172A]">
                      Submit Milestones &amp; Docs
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                      Upload SRS, DFD, ER diagrams, and project deliverables in your Workspace.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-xs font-bold text-[#047857]">
                      2
                    </span>
                    <p className="mt-2.5 text-[13px] font-semibold text-[#0F172A]">
                      Guide &amp; HOD Evaluation
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                      Complete scheduled presentations and rubric evaluations with your panel.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-xs font-bold text-[#047857]">
                      3
                    </span>
                    <p className="mt-2.5 text-[13px] font-semibold text-[#0F172A]">
                      Verified Transcript Ready
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                      Get your tamper-proof verification hash &amp; shareable portfolio link.
                    </p>
                  </div>
                </div>

                <div className="mt-6 flex justify-center">
                  <StudioButton size="sm" onClick={() => router.push("/student")}>
                    Go to Project Workspace <ArrowRight className="h-3.5 w-3.5" />
                  </StudioButton>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {(portfolio?.projects || []).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <StudioBadge tone="emerald">
                              <ShieldCheck className="h-3 w-3" /> Verified
                            </StudioBadge>
                            <StudioBadge tone={statusToTone(rec.finalOutcome)}>
                              {rec.finalOutcome}
                            </StudioBadge>
                          </div>
                          <h3 className="text-base font-semibold text-[#0F172A]">
                            {rec.projectTitle}
                          </h3>
                        </div>
                        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-right">
                          <span className="block text-[11px] font-medium text-[#047857]">
                            Final Score
                          </span>
                          <p className="text-xl font-bold tabular-nums text-[#047857]">
                            {rec.finalComputedMark}
                          </p>
                        </div>
                      </div>

                      <p className="line-clamp-3 text-[13px] leading-relaxed text-[#475569]">
                        {rec.projectAbstract}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                          {rec.trackName} ({rec.academicYear})
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          Guide: {rec.guideName}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(rec.verificationHash);
                          showToast("Verification hash copied.", "success");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-600 transition hover:bg-slate-200"
                        title="Click to copy verification hash"
                      >
                        <Copy className="h-3 w-3" />
                        {rec.verificationHash.slice(0, 14)}…
                      </button>
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-slate-400">
                          {formatShortDate(rec.verifiedAtUtc)}
                        </span>
                        {rec.verifiedRepositoryUrl && (
                          <a
                            href={rec.verifiedRepositoryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#047857]"
                          >
                            Repo <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        <StudioButton
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedRecord(rec)}
                        >
                          View Transcript
                        </StudioButton>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Verification */}
          {(portfolio?.pendingVerificationProjects || []).length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                In-Progress / Pending Verification ({portfolio?.pendingVerificationProjects?.length})
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {(portfolio?.pendingVerificationProjects || []).map((p) => (
                  <div
                    key={p.projectTeamId}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{p.projectTitle}</p>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          {p.trackName} • {p.academicYear} • Guide: {p.guideName}
                        </p>
                      </div>
                    </div>
                    <StudioBadge tone={statusToTone(p.status)}>{p.status}</StudioBadge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Verified Transcript & Rubric Modal */}
      {selectedRecord &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
            onClick={() => setSelectedRecord(null)}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      Verified Academic Transcript
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[#64748B]">
                      {selectedRecord.projectTitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 overflow-y-auto p-6 text-xs">
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {selectedRecord.studentName}{" "}
                    <span className="font-mono text-xs text-slate-600">
                      ({selectedRecord.enrollmentNumber})
                    </span>
                  </p>
                  <p className="mt-1 text-slate-600">
                    {selectedRecord.departmentName} • {selectedRecord.collegeName}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-200/60 bg-white px-3 py-2">
                    <span className="truncate font-mono text-[11px] text-slate-600">
                      Hash: {selectedRecord.verificationHash}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(selectedRecord.verificationHash);
                        showToast("Verification hash copied.", "success");
                      }}
                      className="shrink-0 font-semibold text-[#047857] hover:underline"
                    >
                      Copy
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <StudioCard padding="p-3.5">
                    <span className="text-xs text-slate-500">Final Computed Mark</span>
                    <p className="mt-1 text-xl font-bold text-[#047857]">
                      {selectedRecord.finalComputedMark}
                    </p>
                  </StudioCard>
                  <StudioCard padding="p-3.5">
                    <span className="text-xs text-slate-500">Shared Team Score</span>
                    <p className="mt-1 text-xl font-bold text-[#0F172A]">
                      {selectedRecord.sharedTotalScore}/{selectedRecord.sharedMaxScore}
                    </p>
                  </StudioCard>
                </div>

                {selectedRecord.rubricCriteriaBreakdown?.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[13px] font-semibold text-[#0F172A]">
                      Rubric Breakdown
                    </p>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                      {selectedRecord.rubricCriteriaBreakdown.map((c) => (
                        <div
                          key={c.criterionCode}
                          className="flex items-center justify-between px-3.5 py-2.5"
                        >
                          <span className="text-slate-700">{c.title}</span>
                          <span className="font-semibold tabular-nums text-[#0F172A]">
                            {c.awardedMarks}/{c.maxMarks}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-slate-100 bg-[#F8FAFC] px-6 py-3.5">
                <StudioButton variant="secondary" onClick={() => setSelectedRecord(null)}>
                  Close
                </StudioButton>
              </div>
            </div>
          </div>,
          document.body
        )}
    </StudioShell>
  );
}
