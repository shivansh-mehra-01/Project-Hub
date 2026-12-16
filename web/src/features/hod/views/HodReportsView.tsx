"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, Send, Search } from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { PageErrorState, PageLoadingState } from "@/design-system/patterns/PageStates";
import { ConfirmationDialog } from "@/design-system/patterns/PageStates";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Card, CardContent } from "@/design-system/components/Card";
import { Input } from "@/design-system/components/Input";
import { hodApi, CollegeTrackDto } from "@/lib/api";
import { dynamicEvalApi, DynamicTrackResultsDto } from "@/lib/api/dynamicEvalApi";
import { showToast } from "@/lib/toast";

export const HodReportsView: React.FC = () => {
  useDashboardHeader({ title: "Results & Reports" });

  const [tracks, setTracks] = useState<CollegeTrackDto[]>([]);
  const [selectedTrackId, setSelectedTrackId] = useState<string>("");
  const [results, setResults] = useState<DynamicTrackResultsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  useEffect(() => {
    let active = true;
    hodApi
      .getTracks()
      .then((list) => {
        if (!active) return;
        const arr = list || [];
        setTracks(arr);
        if (arr.length > 0) setSelectedTrackId(arr[0].id);
        else setLoading(false);
      })
      .catch((err: unknown) => {
        if (active) {
          setError((err as Error)?.message || "Failed to load tracks.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadResults = useCallback(async (trackId: string) => {
    if (!trackId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await dynamicEvalApi.getTrackResults(trackId);
      setResults(data);
    } catch (err: unknown) {
      setError((err as Error)?.message || "Failed to load track results.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedTrackId) void loadResults(selectedTrackId);
  }, [selectedTrackId, loadResults]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = results?.rows || [];
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.enrollmentCode.toLowerCase().includes(q) ||
        r.teamCode.toLowerCase().includes(q) ||
        r.projectTitle.toLowerCase().includes(q)
    );
  }, [results, searchQuery]);

  const handlePublish = async () => {
    if (!selectedTrackId) return;
    try {
      setPublishing(true);
      await dynamicEvalApi.publishTrackResults(selectedTrackId);
      showToast("Results published to students.", "success");
      setConfirmPublishOpen(false);
      await loadResults(selectedTrackId);
    } catch (err: unknown) {
      showToast((err as Error)?.message || "Could not publish results.", "error");
    } finally {
      setPublishing(false);
    }
  };

  const handleExportCsv = () => {
    if (!results) return;
    const headers = [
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
          r.teamCode,
          r.projectTitle,
          r.enrollmentCode,
          r.studentName,
          ...results.phases.map((p) => String(r.phaseScores[p.id || ""] ?? 0)),
          String(r.totalScore),
          String(r.maxTotalScore),
          r.grade,
          r.isPassed ? "PASS" : "FAIL",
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

  if (loading && !results) return <PageLoadingState message="Loading department results..." />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Results & Marksheet"
        description="Dynamic phase-wise tabulation, result publication, and CSV export."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {results && (
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Export CSV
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

      <PageErrorState error={error} onRetry={() => void loadResults(selectedTrackId)} />

      {results && !results.resultsPublished && (results.pendingTeamsCount ?? 0) > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <strong>Publish locked:</strong> {results.pendingTeamsCount} active team(s) still have
          pending or unlocked phase marks. Lock all team evaluations before publishing results.
        </div>
      )}

      {/* Controls */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-700">Project Track:</span>
          {tracks.length > 0 ? (
            <select
              value={selectedTrackId}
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
        <div className="relative w-full sm:w-64">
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
                      <div className="font-medium text-slate-800">{r.teamCode}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{r.projectTitle}</div>
                    </td>
                    {results.phases.map((p) => (
                      <td key={p.id || p.name} className="py-2.5 px-3 text-right font-mono text-slate-700">
                        {r.phaseScores[p.id || ""] ?? 0}
                      </td>
                    ))}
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
