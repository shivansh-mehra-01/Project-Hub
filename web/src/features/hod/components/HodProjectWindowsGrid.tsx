"use client";

import React from "react";
import {
  Plus,
  Users,
  Calendar,
  AlertTriangle,
  ArrowRight,
  UserCheck,
  Compass,
} from "lucide-react";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Card, CardContent } from "@/design-system/components/Card";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import { AcademicTrackStatus, CollegeTrackDto, HodProjectDto } from "@/lib/api";

const STATUS_BADGE: Record<AcademicTrackStatus, "success" | "warning" | "neutral" | "danger"> = {
  Open: "success",
  Draft: "neutral",
  Paused: "warning",
  Closed: "danger",
};

interface HodProjectWindowsGridProps {
  tracks: CollegeTrackDto[];
  projects: HodProjectDto[];
  loading: boolean;
  onSelectWindow: (trackId: string) => void;
  onStartNewWindow: () => void;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "No deadline";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "No deadline";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export const HodProjectWindowsGrid: React.FC<HodProjectWindowsGridProps> = ({
  tracks,
  projects,
  loading,
  onSelectWindow,
  onStartNewWindow,
}) => {
  const sortedTracks = React.useMemo(() => {
    const order: Record<string, number> = { Open: 0, Paused: 1, Draft: 2, Closed: 3 };
    return [...tracks].sort((a, b) => {
      const stA = a.status ?? (a.isActive ? "Open" : "Closed");
      const stB = b.status ?? (b.isActive ? "Open" : "Closed");
      const diff = (order[stA] ?? 9) - (order[stB] ?? 9);
      if (diff !== 0) return diff;
      return (a.semesterNumber ?? 99) - (b.semesterNumber ?? 99);
    });
  }, [tracks]);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Project Windows</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select a project window to manage its teams, guides, and evaluation plan.
          </p>
        </div>

        <Button
          size="sm"
          variant="primary"
          onClick={onStartNewWindow}
          leftIcon={<Plus className="h-3.5 w-3.5" />}
        >
          Start New Project Window
        </Button>
      </div>

      {/* Horizontal Window Cards */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-100 border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : sortedTracks.length === 0 ? (
        <Card className="border-slate-200/80 bg-white">
          <CardContent className="p-8">
            <EmptyState
              icon={<Compass className="h-6 w-6" />}
              title="No Project Windows Started"
              description="Start a project window for a semester (e.g., Minor 1 — 5th Sem or Major — 7th Sem) so students can form teams and submit proposals."
              actionLabel="Start New Project Window"
              onAction={onStartNewWindow}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {sortedTracks.map((track) => {
            const status: AcademicTrackStatus = track.status ?? (track.isActive ? "Open" : "Closed");
            const trackTeams = projects.filter((p) => p.academicTrackId === track.id);
            const assignedCount = trackTeams.filter((p) => !!p.guideUserId).length;
            const atRiskCount = trackTeams.filter(
              (p) => p.status === "AtRisk" || p.missedLogStreak >= 2
            ).length;

            return (
              <Card
                key={track.id}
                onClick={() => onSelectWindow(track.id)}
                className="border-slate-200/90 bg-white hover:border-emerald-500/60 hover:shadow-sm transition-all duration-150 cursor-pointer group"
              >
                <CardContent className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Left: Identity & Meta */}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-800 transition-colors truncate">
                        {track.name}
                      </h3>
                      <Badge variant={STATUS_BADGE[status]} dot>
                        {status}
                      </Badge>
                      {track.semesterNumber ? (
                        <Badge variant="info" className="text-[11px] font-medium">
                          Sem {track.semesterNumber}
                        </Badge>
                      ) : null}
                      <span className="text-[11px] font-mono text-slate-400">
                        AY {track.academicYear}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>
                        Coordinator:{" "}
                        <span className="font-medium text-slate-700">
                          {track.coordinatorName || "Unassigned"}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        Final: {formatShortDate(track.finalSubmissionDeadlineUtc)}
                      </span>
                    </div>
                  </div>

                  {/* Right: Compact Inline Metrics & Open Action */}
                  <div className="flex items-center justify-between md:justify-end gap-5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    <div className="flex items-center gap-4 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-semibold text-slate-900">{trackTeams.length}</span>
                        <span className="text-slate-500">Teams</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-600">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-semibold text-slate-900">
                          {assignedCount}/{trackTeams.length}
                        </span>
                        <span className="text-slate-500">Guided</span>
                      </div>

                      {atRiskCount > 0 && (
                        <div className="flex items-center gap-1 text-rose-700 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{atRiskCount} At Risk</span>
                        </div>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
