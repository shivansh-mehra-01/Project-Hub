"use client";

import React from "react";
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  Lock,
  FolderGit2,
  ClipboardCheck,
  CheckCircle2,
  SlidersHorizontal,
  Lightbulb,
  Users,
} from "lucide-react";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { AcademicTrackStatus, CollegeTrackDto, HodProjectDto } from "@/lib/api";

export type WindowInnerTab = "teams" | "evaluation" | "marking" | "ideas" | "rules";

const STATUS_BADGE: Record<AcademicTrackStatus, "success" | "warning" | "neutral" | "danger"> = {
  Open: "success",
  Draft: "neutral",
  Paused: "warning",
  Closed: "danger",
};

function formatShortDate(iso?: string | null): string {
  if (!iso) return "Not set";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not set";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

interface HodWindowWorkspaceHeaderProps {
  track: CollegeTrackDto;
  trackProjects: Array<{ guideUserId?: string | null; status: string; missedLogStreak?: number }>;
  activeTab: WindowInnerTab;
  onTabChange: (tab: WindowInnerTab) => void;
  onBack: () => void;
  onLifecycleAction?: (trackId: string, action: "launch" | "pause" | "resume" | "close") => Promise<void>;
  lifecycleBusy?: boolean;
  readOnlyLifecycle?: boolean;
}

export const HodWindowWorkspaceHeader: React.FC<HodWindowWorkspaceHeaderProps> = ({
  track,
  trackProjects,
  activeTab,
  onTabChange,
  onBack,
  onLifecycleAction,
  lifecycleBusy = false,
  readOnlyLifecycle = false,
}) => {
  const status: AcademicTrackStatus = track.status ?? (track.isActive ? "Open" : "Closed");
  const assignedCount = trackProjects.filter((p) => !!p.guideUserId).length;
  const atRiskCount = trackProjects.filter(
    (p) => p.status === "AtRisk" || (p.missedLogStreak ?? 0) >= 2
  ).length;

  return (
    <div className="sticky top-0 z-20 bg-slate-50/95 backdrop-blur-sm pt-2 -mt-2 space-y-4">
      {/* Canvas-Rooted Page Header + Attached Tabs */}
      <div className="border-b border-slate-200">
        <div className="pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onBack}
              title="Back to Project Windows"
              aria-label="Back to Project Windows"
              className="mt-0.5 h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">{track.name}</h2>
                <Badge variant={STATUS_BADGE[status]} dot>
                  {status}
                </Badge>
                {track.semesterNumber ? (
                  <Badge variant="info" className="text-[11px]">
                    Sem {track.semesterNumber}
                  </Badge>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                <span className="font-mono">AY {track.academicYear}</span>
                <span>•</span>
                <span>
                  Coordinator:{" "}
                  <span className="font-medium text-slate-700">
                    {track.coordinatorName || "Unassigned"}
                  </span>
                </span>
                <span>•</span>
                <span>
                  <span className="font-semibold text-slate-700">{trackProjects.length}</span> Teams
                </span>
                <span>•</span>
                <span>
                  <span className="font-semibold text-slate-700">
                    {assignedCount}/{trackProjects.length}
                  </span>{" "}
                  Guided
                </span>
                {atRiskCount > 0 && (
                  <>
                    <span>•</span>
                    <span className="font-semibold text-rose-700">{atRiskCount} At Risk</span>
                  </>
                )}
                {track.finalSubmissionDeadlineUtc && (
                  <>
                    <span>•</span>
                    <span>Final: {formatShortDate(track.finalSubmissionDeadlineUtc)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {!readOnlyLifecycle && onLifecycleAction && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 pl-11 lg:pl-0">
            {status === "Draft" && (
              <Button
                size="sm"
                variant="primary"
                disabled={lifecycleBusy}
                onClick={() => onLifecycleAction?.(track.id, "launch")}
                leftIcon={<Play className="h-3.5 w-3.5" />}
              >
                Launch
              </Button>
            )}
            {status === "Open" && (
              <Button
                size="sm"
                variant="secondary"
                disabled={lifecycleBusy}
                onClick={() => onLifecycleAction?.(track.id, "pause")}
                leftIcon={<Pause className="h-3.5 w-3.5" />}
              >
                Pause
              </Button>
            )}
            {status === "Paused" && (
              <Button
                size="sm"
                variant="primary"
                disabled={lifecycleBusy}
                onClick={() => onLifecycleAction?.(track.id, "resume")}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Resume
              </Button>
            )}
            {status !== "Closed" && (
              <Button
                size="sm"
                variant="danger"
                disabled={lifecycleBusy}
                onClick={() => onLifecycleAction?.(track.id, "close")}
                leftIcon={<Lock className="h-3.5 w-3.5" />}
              >
                Close Window
              </Button>
            )}
          </div>
          )}
        </div>

        {/* Attached Tabs */}
        <div className="flex items-center gap-1 -mb-px">
          <button
            type="button"
            onClick={() => onTabChange("teams")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "teams"
                ? "border-emerald-700 text-emerald-800"
                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
            }`}
          >
            <FolderGit2 className="h-3.5 w-3.5" />
            <span>Teams ({trackProjects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange("evaluation")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "evaluation"
                ? "border-emerald-700 text-emerald-800"
                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Evaluation Plan</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange("marking")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "marking"
                ? "border-emerald-700 text-emerald-800"
                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Team Marking</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange("ideas")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "ideas"
                ? "border-emerald-700 text-emerald-800"
                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Project Bank</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange("rules")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "rules"
                ? "border-emerald-700 text-emerald-800"
                : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Rules &amp; Deadlines</span>
          </button>
        </div>
      </div>
    </div>
  );
};
