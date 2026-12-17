"use client";

import React, { useMemo, useState } from "react";
import { Search, RotateCcw, ArrowUpDown, Eye } from "lucide-react";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Card } from "@/design-system/components/Card";
import { EmptyState } from "@/design-system/patterns/EmptyState";

export interface WindowTeamRow {
  id: string;
  teamCode: string;
  teamName?: string | null;
  title: string;
  domainTag?: string | null;
  guideUserId?: string | null;
  guideName?: string | null;
  memberCount: number;
  status: string;
}

type SortField = "teamCode" | "title" | "guideName" | "status";
type QuickFilter = "ALL" | "ACTIVE" | "NEEDS_GUIDE" | "AT_RISK" | "COMPLETED";

interface WindowTeamsTableProps {
  teams: WindowTeamRow[];
  onInspect: (teamId: string) => void;
  onAssignGuide: (teamId: string) => void;
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case "ActiveBuild":
      return "Active Build";
    case "PendingGuide":
      return "Pending Guide";
    case "PendingCoordinator":
      return "Pending Coordinator";
    case "PendingHOD":
      return "Pending HOD";
    case "ReadyForViva":
      return "Ready for Viva";
    case "AtRisk":
      return "At Risk";
    default:
      return status;
  }
}

export const WindowTeamsTable: React.FC<WindowTeamsTableProps> = ({
  teams,
  onInspect,
  onAssignGuide,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const [sortField, setSortField] = useState<SortField>("teamCode");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teams
      .filter((t) => {
        if (quickFilter === "ACTIVE" && t.status !== "ActiveBuild") return false;
        if (quickFilter === "NEEDS_GUIDE" && Boolean(t.guideUserId)) return false;
        if (quickFilter === "AT_RISK" && t.status !== "AtRisk") return false;
        if (quickFilter === "COMPLETED" && t.status !== "Completed") return false;

        if (!q) return true;
        return (
          (t.teamName || "").toLowerCase().includes(q) ||
          t.teamCode.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          (t.guideName || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const av =
          sortField === "teamCode"
            ? a.teamName || a.teamCode
            : sortField === "title"
            ? a.title
            : sortField === "guideName"
            ? a.guideName || ""
            : a.status;
        const bv =
          sortField === "teamCode"
            ? b.teamName || b.teamCode
            : sortField === "title"
            ? b.title
            : sortField === "guideName"
            ? b.guideName || ""
            : b.status;
        const cmp = av.localeCompare(bv);
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [teams, searchQuery, quickFilter, sortField, sortDir]);

  const isAnyFilterActive = searchQuery.trim() !== "" || quickFilter !== "ALL";

  if (teams.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          title="No teams in this project window yet"
          description="Teams created by students in this window will appear here."
        />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden border-slate-200/80 bg-white">
      {/* Search & Filter Bar */}
      <div className="p-3.5 sm:px-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search team, project, or guide..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8.5 w-full pl-8 pr-3 text-xs rounded-lg border border-slate-200 bg-slate-50/50 text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "ALL", label: "All" },
              { id: "ACTIVE", label: "Active" },
              { id: "NEEDS_GUIDE", label: "Needs Guide" },
              { id: "AT_RISK", label: "At Risk" },
              { id: "COMPLETED", label: "Completed" },
            ] as const
          ).map((pill) => {
            const active = quickFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setQuickFilter(pill.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-emerald-700 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                }`}
              >
                {pill.label}
              </button>
            );
          })}

          {isAnyFilterActive && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setQuickFilter("ALL");
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer ml-1.5"
              title="Reset filters"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No teams match the current search or filter.
          </div>
        ) : (
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-slate-50/75 border-b border-slate-200 text-slate-600 select-none">
              <tr>
                <th
                  onClick={() => handleSort("teamCode")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Team</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("title")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Project</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("guideName")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Guide</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("status")}
                  className="py-3 px-4 font-semibold text-[11px] uppercase tracking-[0.06em] cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <span>Status</span>
                    <ArrowUpDown className="h-3 w-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-4 text-right font-semibold text-[11px] uppercase tracking-[0.06em] whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-900">
              {filtered.map((p) => {
                const statusVariant =
                  p.status === "Completed"
                    ? "success"
                    : p.status === "ActiveBuild"
                    ? "info"
                    : p.status === "AtRisk"
                    ? "danger"
                    : "neutral";

                const primaryTeamLabel = p.teamName?.trim() || p.teamCode;
                const memberText = `${p.memberCount} ${p.memberCount === 1 ? "Member" : "Members"}`;
                const teamSubtext = p.teamName?.trim() ? `${p.teamCode} • ${memberText}` : memberText;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/75 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{primaryTeamLabel}</div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">{teamSubtext}</div>
                    </td>
                    <td className="py-3 px-4 max-w-sm">
                      <div className="font-medium text-slate-900 truncate" title={p.title}>
                        {p.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {p.domainTag || "Core"}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {p.guideName ? (
                        <span className="font-medium text-slate-800">{p.guideName}</span>
                      ) : (
                        <Badge variant="warning" size="sm">
                          Unassigned
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Badge variant={statusVariant} size="sm" dot>
                        {formatStatusLabel(p.status)}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onInspect(p.id)}
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                        >
                          Details
                        </Button>
                        <button
                          type="button"
                          onClick={() => onAssignGuide(p.id)}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-2 py-1 rounded hover:bg-emerald-50 cursor-pointer"
                        >
                          {p.guideUserId ? "Reassign" : "Assign"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
        <span>
          Showing <strong className="text-slate-700">{filtered.length}</strong> of{" "}
          <strong className="text-slate-700">{teams.length}</strong> teams
        </span>
      </div>
    </Card>
  );
};
