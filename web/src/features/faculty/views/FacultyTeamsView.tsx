"use client";

import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { facultyApi } from "@/lib/api/facultyApi";
import { ProjectProposalDto } from "@/lib/api/types";
import { MentoredTeamCard } from "../components/MentoredTeamCard";
import { Button } from "@/design-system/components/Button";
import { Search, RefreshCw, AlertCircle, Users, ArrowLeft } from "lucide-react";

export const FacultyTeamsView: React.FC = () => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [trackFilter, setTrackFilter] = useState<string>("ALL");

  const teamsQuery = useQuery({
    queryKey: ["faculty", "mentored-teams"],
    queryFn: () => facultyApi.getMentoredTeams(),
  });

  const teams = teamsQuery.data ?? [];
  const isLoading = teamsQuery.isLoading;
  const error = teamsQuery.error
    ? teamsQuery.error instanceof Error
      ? teamsQuery.error.message
      : "Failed to load mentored project teams."
    : null;

  const loadTeams = () => {
    void queryClient.invalidateQueries({ queryKey: ["faculty", "mentored-teams"] });
  };

  const trackOptions = useMemo(() => {
    const labels = new Set<string>();
    for (const t of teams) {
      const label = [
        t.semesterNumber ? `Sem ${t.semesterNumber}` : null,
        t.trackName || null,
      ]
        .filter(Boolean)
        .join(" • ");
      if (label) labels.add(label);
    }
    return Array.from(labels).sort();
  }, [teams]);

  const statusOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of teams) {
      counts.set(t.status, (counts.get(t.status) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [teams]);

  const formatStatusLabel = (status: string) =>
    status.replace(/([a-z])([A-Z])/g, "$1 $2");

  const filteredTeams = useMemo(() => {
    return teams.filter((t) => {
      const matchesSearch =
        searchQuery === "" ||
        t.teamCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.teamName && t.teamName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.domainTag.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === "ALL" || t.status === statusFilter;

      const teamTrackLabel = [
        t.semesterNumber ? `Sem ${t.semesterNumber}` : null,
        t.trackName || null,
      ]
        .filter(Boolean)
        .join(" • ");
      const matchesTrack =
        trackFilter === "ALL" || teamTrackLabel === trackFilter;

      return matchesSearch && matchesStatus && matchesTrack;
    });
  }, [teams, searchQuery, statusFilter, trackFilter]);

  return (
    <div className="space-y-6 pb-12">

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={loadTeams}>
            Retry
          </Button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by team code, project title, or domain..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-slate-50/70 text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto text-xs">
          {trackOptions.length > 0 && (
            <select
              aria-label="Filter by semester or track"
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            >
              <option value="ALL">All Semesters / Tracks</option>
              {trackOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
              statusFilter === "ALL"
                ? "bg-brand-primary text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            All ({teams.length})
          </button>
          {statusOptions.map(([st, count]) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === st
                  ? "bg-brand-primary text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {formatStatusLabel(st)} ({count})
            </button>
          ))}
        </div>
      </div>

      {/* Teams List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-slate-100 border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : filteredTeams.length > 0 ? (
        <div className="space-y-3">
          {filteredTeams.map((team) => (
            <MentoredTeamCard
              key={team.teamId}
              team={team}
              onOpenWorkspace={(teamId) => router.push(`/faculty/teams/${teamId}`)}
            />
          ))}
        </div>
      ) : (
        <div className="p-12 text-center rounded-2xl border border-dashed border-slate-200 bg-white">
          <div className="w-12 h-12 bg-slate-100 text-slate-500 rounded-full flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="font-semibold text-sm text-[#0F172A]">No Teams Found</h3>
          <p className="text-xs text-[#64748B] mt-1 max-w-sm mx-auto">
            {searchQuery || statusFilter !== "ALL" || trackFilter !== "ALL"
              ? "No mentored project teams match the selected filter criteria."
              : "No project teams are currently assigned to your direct faculty guidance."}
          </p>
        </div>
      )}
    </div>
  );
};
