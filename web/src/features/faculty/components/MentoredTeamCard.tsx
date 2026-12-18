import React from "react";
import { ProjectProposalDto } from "@/lib/api/types";
import { Card, CardContent, CardFooter, CardHeader } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Users, ArrowRight, AlertTriangle } from "lucide-react";

export interface MentoredTeamCardProps {
  team: ProjectProposalDto;
  onOpenWorkspace: (teamId: string) => void;
}

export const MentoredTeamCard: React.FC<MentoredTeamCardProps> = ({
  team,
  onOpenWorkspace,
}) => {
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ActiveBuild":
        return <Badge variant="success" dot>Active Build</Badge>;
      case "PendingGuide":
        return <Badge variant="warning" dot>Pending Guide</Badge>;
      case "PendingCoordinator":
        return <Badge variant="info" dot>Pending Coordinator</Badge>;
      case "ReadyForViva":
        return <Badge variant="info" dot>Ready for Viva</Badge>;
      case "Completed":
        return <Badge variant="success" dot>Completed</Badge>;
      case "AtRisk":
        return <Badge variant="danger" dot>At Risk</Badge>;
      case "Rejected":
        return <Badge variant="danger" dot>Rejected</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const isAtRisk = team.status === "AtRisk";

  return (
    <Card className="border-slate-200/90 bg-white shadow-xs hover:border-emerald-400 hover:shadow-md transition-all duration-200">
      <div className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {team.teamName?.trim() ? (
              <>
                <span className="text-sm font-bold text-slate-900">
                  {team.teamName.trim()}
                </span>
                <Badge variant="neutral" className="font-mono text-[11px]">
                  {team.teamCode}
                </Badge>
              </>
            ) : (
              <Badge variant="neutral" className="font-mono text-xs font-semibold">
                {team.teamCode}
              </Badge>
            )}
            {(team.semesterNumber || team.trackName) && (
              <Badge variant="info" className="text-[11px] font-medium">
                {[
                  team.semesterNumber ? `Sem ${team.semesterNumber}` : null,
                  team.trackName || null,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </Badge>
            )}
            {isAtRisk && (
              <span
                className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-red-100 text-red-800 border border-red-200"
                title="Team flagged At Risk due to missed logs or academic delay"
              >
                <AlertTriangle className="w-3 h-3" /> At Risk
              </span>
            )}
            {getStatusBadge(team.status)}
          </div>

          <div>
            <h3 className="font-bold text-sm text-[#0F172A] leading-snug" title={team.title}>
              {team.title}
            </h3>
            <p className="text-xs text-slate-700 line-clamp-2 mt-1 leading-relaxed">
              {team.abstract || "No project abstract provided."}
            </p>
          </div>

          {(team.domainTag || team.sdgCode) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {team.domainTag && (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                  {team.domainTag}
                </span>
              )}
              {team.sdgCode && (
                <Badge variant="sdg" sdgNumber={parseInt(team.sdgCode.replace(/\D/g, "") || "9", 10)}>
                  {team.sdgCode}
                </Badge>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 lg:flex-col lg:items-end lg:border-t-0 lg:pt-0">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700 lg:flex-col lg:items-end lg:gap-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
              <Users className="w-3.5 h-3.5 text-slate-600" />
              {team.memberCount} {team.memberCount === 1 ? "Student" : "Students"}
            </span>
            {team.similarityScorePct !== undefined && team.similarityScorePct !== null && (
              <span
                className={
                  team.similarityScorePct > 20
                    ? "font-semibold text-amber-700"
                    : "font-semibold text-emerald-700"
                }
              >
                {team.similarityScorePct}% similarity overlap
              </span>
            )}
          </div>

          <Button
            size="sm"
            variant="primary"
            onClick={() => onOpenWorkspace(team.teamId)}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Open Workspace
          </Button>
        </div>
      </div>
    </Card>
  );
};
