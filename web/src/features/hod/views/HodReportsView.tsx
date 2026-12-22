"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Download, Lock, Search } from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { hodApi } from "@/lib/api";
import { evalApi } from "@/lib/api/evalApi";

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const HodReportsView: React.FC = () => {
  useDashboardHeader({ title: "Results & Reports" });
  const [selectedTrackId, setSelectedTrackId] = useState("");
  const [search, setSearch] = useState("");

  const tracksQuery = useQuery({
    queryKey: ["hod", "tracks"],
    queryFn: () => hodApi.getTracks(),
  });

  const tracks = tracksQuery.data ?? [];
  const effectiveTrackId = selectedTrackId || tracks[0]?.id || "";

  const resultsQuery = useQuery({
    queryKey: ["eval", "results", effectiveTrackId],
    queryFn: () => evalApi.getTrackResults(effectiveTrackId),
    enabled: Boolean(effectiveTrackId),
  });

  const results = resultsQuery.data;

  const filteredRows = useMemo(() => {
    const rows = results?.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        (r.enrollmentCode || "").toLowerCase().includes(q) ||
        r.teamCode.toLowerCase().includes(q) ||
        r.projectTitle.toLowerCase().includes(q)
    );
  }, [results?.rows, search]);

  const handleExportCsv = () => {
    if (!results) return;
    const headers = [
      "Enrollment",
      "Student",
      "Team",
      "Project",
      "Guide",
      ...results.stages.map((s) => `${s.title} (${s.maxMarks})`),
      `Total (${results.totalMaxMarks})`,
      "Status",
    ];
    const csvRows = [
      headers.map(escapeCsvCell).join(","),
      ...filteredRows.map((r) =>
        [
          r.enrollmentCode || "",
          r.studentName,
          r.teamCode,
          r.projectTitle,
          r.guideName || "",
          ...results.stages.map((s) => {
            const v = r.stageMarks[s.id];
            return v === null || v === undefined ? "" : String(v);
          }),
          String(r.totalEarned),
          r.allStagesLocked ? "Locked" : "Pending",
        ]
          .map(escapeCsvCell)
          .join(",")
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${results.trackName.replace(/\s+/g, "_")}_Marksheet.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={effectiveTrackId}
            onChange={(e) => setSelectedTrackId(e.target.value)}
            className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800"
          >
            {tracks.length === 0 ? (
              <option value="">No project windows</option>
            ) : (
              tracks.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.name}
                </option>
              ))
            )}
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, roll no, team..."
              className="h-9 pl-8 w-64 text-xs bg-white"
            />
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={!results || filteredRows.length === 0}
          onClick={handleExportCsv}
          leftIcon={<Download className="w-3.5 h-3.5" />}
        >
          Export CSV
        </Button>
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {resultsQuery.isLoading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading marksheet...</div>
        ) : !results || results.stages.length === 0 ? (
          <div className="p-14 text-center space-y-2">
            <ClipboardList className="w-7 h-7 mx-auto text-slate-400" />
            <h3 className="text-sm font-bold text-slate-900">No Evaluation Plan Yet</h3>
            <p className="text-xs text-slate-500">
              Create and publish an evaluation plan inside a project window to see marksheets here.
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No students found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Student</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Team</th>
                  {results.stages.map((st) => (
                    <th key={st.id} className="py-3 px-2.5 font-semibold text-right max-w-[125px] whitespace-normal leading-tight align-bottom">
                      {st.title}
                      <span className="block font-mono text-[10px] font-normal text-slate-400">
                        /{st.maxMarks}
                      </span>
                    </th>
                  ))}
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">
                    Total
                    <span className="block font-mono text-[10px] font-normal text-slate-400">
                      /{results.totalMaxMarks}
                    </span>
                  </th>
                  <th className="py-3 px-4 font-semibold text-center whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => (
                  <tr key={`${row.teamId}-${row.studentId}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{row.studentName}</div>
                      <div className="font-mono text-[10.5px] text-slate-500">
                        {row.enrollmentCode || "—"}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-[11px] font-semibold text-slate-700">
                        {row.teamCode}
                      </div>
                      <div className="text-[10.5px] text-slate-500 max-w-[180px] truncate">
                        {row.projectTitle}
                      </div>
                    </td>
                    {results.stages.map((st) => {
                      const val = row.stageMarks[st.id];
                      const stStatus = row.stageStatuses?.[st.id];
                      return (
                        <td
                          key={st.id}
                          title={stStatus && stStatus !== "Empty" ? stStatus : undefined}
                          className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                            stStatus === "Draft" ? "text-amber-600" : "text-slate-700"
                          }`}
                        >
                          {val === null || val === undefined ? "—" : val}
                          {stStatus === "Draft" && val !== null && val !== undefined && (
                            <span className="ml-1 text-[9px] font-sans uppercase text-amber-500">D</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                      {row.totalEarned}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      {row.allStagesLocked ? (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
