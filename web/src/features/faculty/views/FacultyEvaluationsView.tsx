"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, ShieldAlert, Users } from "lucide-react";
import { AssignedDefenseTeamDto } from "@/lib/api/types";
import { facultyApi } from "@/lib/api/facultyApi";
import { Card, CardContent } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { TeamPhaseReviewPanel } from "@/features/faculty/components/TeamPhaseReviewPanel";

export const FacultyEvaluationsView: React.FC = () => {
  const [teams, setTeams] = useState<AssignedDefenseTeamDto[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    facultyApi
      .getAssignedDefenseTeams()
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setTeams(list);
        if (list.length > 0) {
          setSelectedTeamId(list[0].teamId);
        }
      })
      .catch(() => {
        if (active) setTeams([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedTeam = useMemo(
    () => teams.find((t) => t.teamId === selectedTeamId) || null,
    [teams, selectedTeamId]
  );

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-slate-500">
          Loading assigned viva defense teams...
        </CardContent>
      </Card>
    );
  }

  if (teams.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-2">
          <Award className="w-8 h-8 mx-auto text-slate-400" />
          <p className="text-sm font-semibold text-slate-900">No Assigned Viva Teams</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Teams will appear here once your Project Coordinator assigns you to a Viva Panel for their track.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Assigned Defense Teams */}
      <div className="lg:col-span-4 space-y-2">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-1">
          Assigned Teams ({teams.length})
        </div>
        {teams.map((t) => {
          const isSelected = t.teamId === selectedTeamId;
          return (
            <button
              key={t.teamId}
              type="button"
              onClick={() => setSelectedTeamId(t.teamId)}
              className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                isSelected
                  ? "border-brand-primary bg-emerald-50/40"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-slate-500">{t.teamCode}</span>
                <Badge variant={t.isGuideConflict ? "warning" : "info"} size="sm">
                  {t.isGuideConflict ? "Own Mentored Team" : t.checkpointType || "Viva Panel"}
                </Badge>
              </div>
              <p className="text-sm font-semibold text-slate-900 mt-1 line-clamp-1">{t.title}</p>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                <Users className="w-3.5 h-3.5" />
                <span>{(t.members || []).length} members</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Right: Dynamic Viva Panel Phase Scoring */}
      <div className="lg:col-span-8 space-y-4">
        {selectedTeam && (
          <>
            {selectedTeam.isGuideConflict && (
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Conflict-of-Interest Guard Active</p>
                  <p className="mt-0.5">
                    You are the Faculty Guide for this team, so Viva Panel scoring is locked for you.
                  </p>
                </div>
              </div>
            )}
            <TeamPhaseReviewPanel
              teamId={selectedTeam.teamId}
              members={(selectedTeam.members || []).map((m) => ({
                userId: m.userId,
                fullName: m.fullName,
                enrollmentCode: m.enrollmentCode,
              }))}
              onlyEvaluatorType="VivaPanel"
            />
          </>
        )}
      </div>
    </div>
  );
};
