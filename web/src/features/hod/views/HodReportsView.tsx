"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Download, Send, Search, Users } from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { PageErrorState } from "@/design-system/patterns/PageStates";
import { ConfirmationDialog } from "@/design-system/patterns/PageStates";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Card, CardContent } from "@/design-system/components/Card";
import { Input } from "@/design-system/components/Input";
import { hodApi, CollegeTrackDto, HodProjectDto } from "@/lib/api";
import { DynamicTrackResultsDto } from "@/lib/api/dynamicEvalApi";
import { evaluationWorkflowApi } from "@/lib/api/evaluationWorkflowApi";
import { showToast } from "@/lib/toast";

export const HodReportsView: React.FC = () => {
  useDashboardHeader({ title: "Results & Reports" });
  const queryClient = useQueryClient();

  const [selectedTrackId, setSelectedTrackId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "EVALUATED" | "PENDING">("ALL");
  const [publishing, setPublishing] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  const tracksQuery = useQuery({
    queryKey: ["hod", "tracks"],
    queryFn: () => hodApi.getTracks(),
  });

  const tracks = tracksQuery.data ?? [];
  const effectiveTrackId = selectedTrackId || tracks[0]?.id || "";

  const resultsQuery = useQuery({
    queryKey: ["hod", "track-results", effectiveTrackId],
    queryFn: async () => {
      const [data, projectsList] = await Promise.all([
        evaluationWorkflowApi.getTrackResults(effectiveTrackId),
        hodApi.getProjects({ trackId: effectiveTrackId }).catch(() => [] as HodProjectDto[]),
      ]);
      return { results: data, trackTeams: projectsList || [] };
    },
    enabled: Boolean(effectiveTrackId),
  });

  const results = resultsQuery.data?.results ?? null;
  const trackTeams = resultsQuery.data?.trackTeams ?? [];
  const loading = tracksQuery.isLoading || (Boolean(effectiveTrackId) && resultsQuery.isLoading);
  const rawError = tracksQuery.error || resultsQuery.error;
  const error = rawError
    ? rawError instanceof Error
      ? rawError.message
      : "Failed to load department results."
    : null;

  const loadResults = async (trackId: string) => {
    await queryClient.invalidateQueries({ queryKey: ["hod", "track-results", trackId] });
  };

  const teamNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of trackTeams) {
      if (p.teamName?.trim()) {
        map.set(p.id, p.teamName.trim());
      }
    }
    return map;
  }, [trackTeams]);

  const summary = useMemo(() => {
    const rows = results?.rows || [];
    const evaluated = rows.filter((r) => r.isEvaluationComplete !== false).length;
    const pending = rows.length - evaluated;
    const passed = rows.filter((r) => r.isEvaluationComplete !== false && r.isPassed).length;
    return { total: rows.length, evaluated, pending, passed };
  }, [results]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = results?.rows || [];
    return rows.filter((r) => {
      if (statusFilter === "EVALUATED" && r.isEvaluationComplete === false) return false;
      if (statusFilter === "PENDING" && r.isEvaluationComplete !== false) return false;
      if (!q) return true;
      const tName = (teamNameById.get(r.teamId) || "").toLowerCase();
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.enrollmentCode.toLowerCase().includes(q) ||
        r.teamCode.toLowerCase().includes(q) ||
        tName.includes(q) ||
        r.projectTitle.toLowerCase().includes(q)
      );
    });
  }, [results, searchQuery, statusFilter, teamNameById]);

  const handlePublish = async () => {
    if (!effectiveTrackId) return;
    try {
      setPublishing(true);
      await evaluationWorkflowApi.publishTrackResults(effectiveTrackId);
      showToast("Results published to students.", "success");
      setConfirmPublishOpen(false);
      await loadResults(effectiveTrackId);
    } catch (err: unknown) {
      showToast((err as Error)?.message || "Could not publish results.", "error");
    } finally {
      setPublishing(false);
    }
  };

  const handleExportCsv = () => {
    if (!results) return;
    const headers = [
      "Team Name",
      "Team Code",
      "Project Title",
      "Enrollment",
      "Student Name",
      ...results.phases.map((p) => `${p.name} (${p.maxMarks})`),
      "Total",
      "Max Total",
      "Grade",
      "Result",
    ];
    const lines = [
      headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(","),
      ...filteredRows.map((r) =>
        [
          teamNameById.get(r.teamId) || "",
          r.teamCode,
          r.projectTitle,
          r.enrollmentCode,
          r.studentName,
          ...results.phases.map((p) =>
            r.isEvaluationComplete === false && !(p.id && r.phaseScores[p.id])
              ? ""
              : String(r.phaseScores[p.id || ""] ?? 0)
          ),
          r.isEvaluationComplete === false ? "" : String(r.totalScore),
          String(r.maxTotalScore),
          r.isEvaluationComplete === false ? "" : r.grade,
          r.isEvaluationComplete === false ? "PENDING" : r.isPassed ? "PASS" : "FAIL",
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Department_Results_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportTeamsCsv = () => {
    if (trackTeams.length === 0) return;
    const headers = ["Team Name", "Team Code", "Project Title", "Domain", "Guide", "Members", "Status"];
    const lines = [
      headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(","),
      ...trackTeams.map((t) =>
        [
          t.teamName || "",
          t.teamCode,
          t.title,
          t.domainTag || "",
          t.guideName || "Unassigned",
          String(t.memberCount),
          t.status,
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Department_Teams_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !results) {
    return (
      <div className="space-y-5 skeleton-shimmer rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-6 w-48 rounded bg-slate-200" />
            <div className="h-3.5 w-80 rounded bg-slate-100" />
          </div>
          <div className="flex gap-2">
            <div className="h-8 w-32 rounded-lg bg-slate-200" />
            <div className="h-8 w-32 rounded-lg bg-slate-200" />
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-xl border border-slate-200 bg-white p-4 flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-slate-100" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3 w-20 rounded bg-slate-100" />
                <div className="h-5 w-12 rounded bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
        <div className="h-64 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="h-8 w-full rounded bg-slate-100" />
          <div className="h-10 w-full rounded bg-slate-50" />
          <div className="h-10 w-full rounded bg-slate-50" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Results & Marksheet"
        description="Dynamic phase-wise tabulation, result publication, and CSV export."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {trackTeams.length > 0 && (
              <Button variant="secondary" size="sm" onClick={handleExportTeamsCsv}>
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Export Teams CSV
              </Button>
            )}
            {results && (
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Export Marksheet CSV
              </Button>
            )}
            {results && !results.resultsPublished && (
              <Button
                variant="primary"
                size="sm"
                disabled={(results.pendingTeamsCount ?? 0) > 0 || results.rows.length === 0}
                title={
                  (results.pendingTeamsCount ?? 0) > 0
                    ? `${results.pendingTeamsCount} team(s) still have pending/unlocked evaluations`
                    : undefined
                }
                onClick={() => setConfirmPublishOpen(true)}
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Publish Results
              </Button>
            )}
            {results?.resultsPublished && (
              <Badge variant="success" size="sm">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                Published
              </Badge>
            )}
          </div>
        }
      />

      <PageErrorState error={error} onRetry={() => void loadResults(effectiveTrackId)} />

      {results && !results.resultsPublished && (results.pendingTeamsCount ?? 0) > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <strong>Publish locked:</strong> {results.pendingTeamsCount} active team(s) still have
          pending or unlocked phase marks. Lock all team evaluations before publishing results.
        </div>
      )}

      {/* Summary Strip */}
      {results && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Card className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Students</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums">{summary.total}</div>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Evaluated</div>
              <div className="text-lg font-bold text-emerald-700 tabular-nums">{summary.evaluated}</div>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Pending Locks</div>
              <div className="text-lg font-bold text-amber-700 tabular-nums">{summary.pending}</div>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Result Status</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {results.resultsPublished
                  ? "Published"
                  : (results.pendingTeamsCount ?? 0) > 0
                  ? `${results.pendingTeamsCount} Team(s) Pending`
                  : "Ready to Publish"}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Controls */}
      <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Project Track:</span>
            {tracks.length > 0 ? (
              <select
                value={effectiveTrackId}
                onChange={(e) => setSelectedTrackId(e.target.value)}
                className="h-8 text-xs border border-slate-200 rounded-md px-2.5 bg-white"
              >
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-slate-500">No tracks found</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                { id: "ALL", label: `All (${summary.total})` },
                { id: "EVALUATED", label: `Evaluated (${summary.evaluated})` },
                { id: "PENDING", label: `Pending (${summary.pending})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  statusFilter === opt.id
                    ? "bg-emerald-700 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="relative w-full lg:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student, USN, or team..."
            className="pl-8 h-8 text-xs"
          />
        </div>
      </Card>

      {/* Dynamic Results Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {!results || filteredRows.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No student evaluation records found for this track yet.
            </p>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Student</th>
                  <th className="py-2.5 px-4 font-semibold">Team</th>
                  {results.phases.map((p) => (
                    <th key={p.id || p.name} className="py-2.5 px-3 font-semibold text-right">
                      {p.name} <span className="text-slate-400 font-normal">({p.maxMarks})</span>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                  <th className="py-2.5 px-3 font-semibold text-center">Grade</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((r) => (
                  <tr key={`${r.teamId}-${r.studentUserId}`} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{r.studentName}</div>
                      <div className="text-[11px] font-mono text-slate-500">{r.enrollmentCode}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {teamNameById.get(r.teamId) || r.teamCode}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">
                        {teamNameById.get(r.teamId) ? `${r.teamCode} · ` : ""}
                        {r.projectTitle}
                      </div>
                    </td>
                    {results.phases.map((p) => {
                      const rawScore = r.phaseScores[p.id || ""];
                      const showDash = r.isEvaluationComplete === false && !rawScore;
                      return (
                        <td key={p.id || p.name} className="py-2.5 px-3 text-right font-mono text-slate-700">
                          {showDash ? "—" : rawScore ?? 0}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {r.isEvaluationComplete === false && r.totalScore === 0
                        ? "—"
                        : `${r.totalScore} / ${r.maxTotalScore}`}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold">
                      {r.isEvaluationComplete === false ? "—" : r.grade}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      {r.isEvaluationComplete === false ? (
                        <Badge variant="neutral" size="sm">Pending</Badge>
                      ) : (
                        <Badge variant={r.isPassed ? "success" : "danger"} size="sm">
                          {r.isPassed ? "PASS" : "FAIL"}
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <ConfirmationDialog
        isOpen={confirmPublishOpen}
        onClose={() => setConfirmPublishOpen(false)}
        onConfirm={handlePublish}
        title="Publish Track Results"
        description="Once published, students will be able to view their phase-wise marks and final grades in their workspace."
        confirmText="Publish Results"
        isLoading={publishing}
      />
    </div>
  );
};
