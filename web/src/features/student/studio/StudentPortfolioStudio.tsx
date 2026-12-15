"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  GraduationCap,
  ShieldCheck,
  Copy,
  ExternalLink,
  Globe,
  Lock,
  FileText,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import { StudioShell } from "./StudioShell";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioDrawer,
  StudioEmptyState,
  StudioErrorBanner,
  StudioSkeleton,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";
import type { StudentAcademicRecordDto } from "@/lib/api/types";

export function StudentPortfolioStudio() {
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
          <StudioCard className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-emerald-600" />
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Verified Academic Portfolio
                </h1>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {portfolio?.studentName} • {portfolio?.enrollmentNumber} • {portfolio?.departmentName}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StudioBadge tone={portfolio?.allowPublicPortfolio ? "emerald" : "neutral"}>
                {portfolio?.allowPublicPortfolio ? (
                  <>
                    <Globe className="h-3 w-3" /> Public
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" /> Private
                  </>
                )}
              </StudioBadge>
              <StudioButton
                size="sm"
                variant="secondary"
                loading={toggling}
                onClick={handleToggleVisibility}
              >
                {portfolio?.allowPublicPortfolio ? "Make Private" : "Make Public"}
              </StudioButton>
              {portfolio?.allowPublicPortfolio && portfolio?.publicPortfolioShareUrl && (
                <StudioButton size="sm" onClick={handleCopyShareUrl}>
                  <Copy className="h-3.5 w-3.5" /> Copy Share Link
                </StudioButton>
              )}
            </div>
          </StudioCard>

          {/* Verified Projects */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Verified Project Records ({portfolio?.projects.length ?? 0})
            </h2>

            {(portfolio?.projects || []).length === 0 ? (
              <StudioEmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title="No verified projects yet"
                description="Once your project evaluation is finalized and verified, your academic transcript and verification hash will appear here."
              />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {(portfolio?.projects || []).map((rec) => (
                  <StudioCard key={rec.id} className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <StudioBadge tone="emerald">
                            <ShieldCheck className="h-3 w-3" /> Verified
                          </StudioBadge>
                          <StudioBadge tone={statusToTone(rec.finalOutcome)}>
                            {rec.finalOutcome}
                          </StudioBadge>
                        </div>
                        <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {rec.projectTitle}
                        </h3>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Final Mark
                        </span>
                        <p className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-500">
                          {rec.finalComputedMark}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {rec.projectAbstract}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{rec.trackName}</span>
                      <span>•</span>
                      <span>{rec.academicYear}</span>
                      <span>•</span>
                      <span>Guide: {rec.guideName}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] dark:border-slate-800">
                      <span className="font-mono text-slate-400">
                        Hash: {rec.verificationHash.slice(0, 14)}…
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(rec)}
                          className="font-medium text-emerald-700 hover:underline dark:text-emerald-500"
                        >
                          View Transcript
                        </button>
                        {rec.verifiedRepositoryUrl && (
                          <a
                            href={rec.verifiedRepositoryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-500"
                          >
                            Repo <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        <span className="text-slate-400">
                          Verified {formatShortDate(rec.verifiedAtUtc)}
                        </span>
                      </div>
                    </div>
                  </StudioCard>
                ))}
              </div>
            )}
          </div>

          {/* Pending Verification */}
          {(portfolio?.pendingVerificationProjects || []).length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                In-Progress / Pending Verification
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {(portfolio?.pendingVerificationProjects || []).map((p) => (
                  <StudioCard key={p.projectTeamId} padding="p-4" className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <FileText className="h-3.5 w-3.5 text-amber-500" />
                        {p.projectTitle}
                      </span>
                      <StudioBadge tone={statusToTone(p.status)}>{p.status}</StudioBadge>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.trackName} • {p.academicYear} • Guide: {p.guideName}
                    </p>
                  </StudioCard>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {/* Verified Transcript & Rubric Drawer */}
      <StudioDrawer
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title="Verified Academic Transcript"
        subtitle={selectedRecord?.projectTitle}
      >
        {selectedRecord && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                {selectedRecord.studentName} ({selectedRecord.enrollmentNumber})
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {selectedRecord.departmentName} • {selectedRecord.collegeName}
              </p>
              <p className="mt-2 font-mono text-[11px] text-slate-500">
                Verification Hash: {selectedRecord.verificationHash}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StudioCard padding="p-3">
                <span className="text-slate-500">Final Computed Mark</span>
                <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-500">
                  {selectedRecord.finalComputedMark}
                </p>
              </StudioCard>
              <StudioCard padding="p-3">
                <span className="text-slate-500">Shared Team Score</span>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {selectedRecord.sharedTotalScore}/{selectedRecord.sharedMaxScore}
                </p>
              </StudioCard>
            </div>

            {selectedRecord.rubricCriteriaBreakdown?.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Rubric Breakdown
                </p>
                {selectedRecord.rubricCriteriaBreakdown.map((c) => (
                  <div
                    key={c.criterionCode}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800"
                  >
                    <span className="text-slate-600 dark:text-slate-300">{c.title}</span>
                    <span className="font-semibold tabular-nums">
                      {c.awardedMarks}/{c.maxMarks}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </StudioDrawer>
    </StudioShell>
  );
}
