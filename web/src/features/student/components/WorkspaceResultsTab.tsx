"use client";

import React, { useEffect, useState } from "react";
import { Award, Calendar, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { dynamicEvalApi, TeamPhaseStatusDto } from "@/lib/api/dynamicEvalApi";
import { StudentVivaResultDto } from "@/lib/api/types";

interface WorkspaceResultsTabProps {
  evaluation?: StudentVivaResultDto | null;
}

export const WorkspaceResultsTab: React.FC<WorkspaceResultsTabProps> = ({ evaluation }) => {
  const [phases, setPhases] = useState<TeamPhaseStatusDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    dynamicEvalApi
      .getStudentPhases()
      .then((res) => {
        if (active) setPhases(res || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasPublishedScores = phases.some((p) => p.scores.length > 0);
  const totalAwarded = phases.reduce((s, p) => s + p.totalAwarded, 0);
  const totalMax = phases.reduce((s, p) => s + p.maxMarks, 0);

  return (
    <div className="space-y-4">
      {/* Viva Defense Schedule */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand-primary" />
            Viva Defense Schedule
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600">
          {evaluation?.schedule ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div>
                <div className="text-slate-400">Panel</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {evaluation.schedule.panelName || "Scheduled Panel"}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Date &amp; Time</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {evaluation.schedule.scheduledDateUtc
                    ? new Date(evaluation.schedule.scheduledDateUtc).toLocaleString()
                    : "TBA"}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Venue / Link</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {evaluation.schedule.venueOrLink || "TBA"}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-slate-500 py-2">
              <Clock className="w-4 h-4" />
              <span>Your Coordinator has not scheduled your Viva Defense panel yet.</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Published Phase Scores */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Award className="w-4 h-4 text-brand-primary" />
            Evaluation Results
          </CardTitle>
          {hasPublishedScores && (
            <Badge variant="success" size="sm">
              Total: {totalAwarded} / {totalMax}
            </Badge>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-xs text-slate-500 py-4">Loading results...</p>
          ) : !hasPublishedScores ? (
            <p className="text-xs text-slate-500 py-4">
              Your phase-wise marks and final grade will appear here once published by your HOD.
            </p>
          ) : (
            <div className="space-y-3">
              {phases.map((p) => (
                <div
                  key={p.phaseId}
                  className="p-3 rounded-lg border border-slate-200/80 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {p.orderIndex}. {p.name}
                    </span>
                    <Badge variant="info" size="sm">
                      {p.totalAwarded} / {p.maxMarks}
                    </Badge>
                  </div>
                  {p.scores.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-slate-100">
                      {p.criteria.map((c) => {
                        const match = p.scores.find((s) => s.criterionId === c.id);
                        return (
                          <div key={c.id || c.title} className="flex items-center justify-between text-slate-600">
                            <span>
                              {c.title} ({c.scoringType})
                            </span>
                            <span className="font-mono font-semibold text-slate-900">
                              {match ? match.score : 0} / {c.maxMarks}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
