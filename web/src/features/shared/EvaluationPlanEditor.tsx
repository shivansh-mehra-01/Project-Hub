"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, CheckCircle2, FileText, Save } from "lucide-react";
import { Card, CardContent } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import {
  dynamicEvalApi,
  EvaluationPhaseDto,
  TrackEvaluationPlanDto,
} from "@/lib/api/dynamicEvalApi";
import { showToast } from "@/lib/toast";

interface EvaluationPlanEditorProps {
  trackId: string;
  trackName?: string;
  onSaved?: (plan: TrackEvaluationPlanDto) => void;
}

export const EvaluationPlanEditor: React.FC<EvaluationPlanEditorProps> = ({
  trackId,
  trackName,
  onSaved,
}) => {
  const [phases, setPhases] = useState<EvaluationPhaseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trackId) return;
    let active = true;
    setLoading(true);
    setError(null);
    dynamicEvalApi
      .getTrackPlan(trackId)
      .then((plan) => {
        if (!active) return;
        setPhases(plan.phases || []);
      })
      .catch((err: unknown) => {
        if (active) setError((err as Error)?.message || "Could not load evaluation plan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [trackId]);

  const totalMarks = phases.reduce(
    (sum, p) => sum + p.criteria.reduce((cSum, c) => cSum + (Number(c.maxMarks) || 0), 0),
    0
  );

  const addPhase = () => {
    setPhases((prev) => [
      ...prev,
      {
        orderIndex: prev.length + 1,
        name: `Evaluation ${prev.length + 1}`,
        evaluatorType: "FacultyGuide",
        requiresDeliverable: true,
        deliverableLabel: `Evaluation ${prev.length + 1} PDF`,
        allowedFileTypes: "pdf,ppt,pptx",
        maxMarks: 10,
        criteria: [{ orderIndex: 1, title: "Core Assessment", maxMarks: 10, scoringType: "Team" }],
      },
    ]);
  };

  const removePhase = (phaseIdx: number) => {
    setPhases((prev) => prev.filter((_, i) => i !== phaseIdx));
  };

  const updatePhase = (phaseIdx: number, patch: Partial<EvaluationPhaseDto>) => {
    setPhases((prev) => prev.map((p, i) => (i === phaseIdx ? { ...p, ...patch } : p)));
  };

  const addCriterion = (phaseIdx: number) => {
    setPhases((prev) =>
      prev.map((p, i) =>
        i === phaseIdx
          ? {
              ...p,
              criteria: [
                ...p.criteria,
                {
                  orderIndex: p.criteria.length + 1,
                  title: "New Criterion",
                  maxMarks: 10,
                  scoringType: "Team",
                },
              ],
            }
          : p
      )
    );
  };

  const updateCriterion = (
    phaseIdx: number,
    critIdx: number,
    patch: Partial<EvaluationPhaseDto["criteria"][number]>
  ) => {
    setPhases((prev) =>
      prev.map((p, i) =>
        i === phaseIdx
          ? {
              ...p,
              criteria: p.criteria.map((c, j) => (j === critIdx ? { ...c, ...patch } : c)),
            }
          : p
      )
    );
  };

  const removeCriterion = (phaseIdx: number, critIdx: number) => {
    setPhases((prev) =>
      prev.map((p, i) =>
        i === phaseIdx
          ? { ...p, criteria: p.criteria.filter((_, j) => j !== critIdx) }
          : p
      )
    );
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      const saved = await dynamicEvalApi.saveTrackPlan(trackId, phases);
      setPhases(saved.phases);
      showToast("Evaluation plan saved.", "success");
      onSaved?.(saved);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || (err as Error)?.message || "Could not save evaluation plan.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          Loading evaluation plan...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-white">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {trackName ? `${trackName} — Evaluation Plan` : "Track Evaluation Plan"}
            </h3>
            <Badge variant={totalMarks === 100 ? "success" : "info"} size="sm">
              Total: {totalMarks} Marks
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Add evaluation phases, required deliverables, and sub-point criteria.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={addPhase}>
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Evaluation Phase
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave} isLoading={saving}>
            <Save className="w-3.5 h-3.5 mr-1" />
            Save Plan
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {phases.map((phase, pIdx) => {
          const phaseSum = phase.criteria.reduce((s, c) => s + (Number(c.maxMarks) || 0), 0);
          return (
            <Card key={`${pIdx}-${phase.id || "new"}`} className="border-slate-200 bg-white">
              <CardContent className="p-4 space-y-4">
                {/* Phase Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {pIdx + 1}
                    </span>
                    <Input
                      value={phase.name}
                      onChange={(e) => updatePhase(pIdx, { name: e.target.value })}
                      placeholder="Phase Name (e.g. Evaluation 1 — Synopsis)"
                      className="max-w-sm h-8 text-xs font-semibold"
                    />
                    <select
                      value={phase.evaluatorType}
                      onChange={(e) =>
                        updatePhase(pIdx, {
                          evaluatorType: e.target.value as EvaluationPhaseDto["evaluatorType"],
                        })
                      }
                      className="h-8 text-xs border border-slate-200 rounded-md px-2 bg-white"
                    >
                      <option value="FacultyGuide">Evaluated by: Faculty Guide</option>
                      <option value="VivaPanel">Evaluated by: Viva Panel</option>
                    </select>
                    <Badge variant="neutral" size="sm">{phaseSum} Marks</Badge>
                  </div>
                  {phases.length > 1 && (
                    <Button variant="ghost" size="sm" onClick={() => removePhase(pIdx)}>
                      <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                    </Button>
                  )}
                </div>

                {/* Deliverable Rule */}
                <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs">
                  <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={phase.requiresDeliverable}
                      onChange={(e) => updatePhase(pIdx, { requiresDeliverable: e.target.checked })}
                    />
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    Require Student Upload
                  </label>
                  {phase.requiresDeliverable && (
                    <>
                      <Input
                        value={phase.deliverableLabel || ""}
                        onChange={(e) => updatePhase(pIdx, { deliverableLabel: e.target.value })}
                        placeholder="Document label (e.g. Synopsis PDF)"
                        className="w-48 h-7 text-xs"
                      />
                      <select
                        value={phase.allowedFileTypes}
                        onChange={(e) => updatePhase(pIdx, { allowedFileTypes: e.target.value })}
                        className="h-7 text-xs border border-slate-200 rounded px-2 bg-white"
                      >
                        <option value="pdf">PDF only</option>
                        <option value="pdf,ppt,pptx">PDF or PPT</option>
                      </select>
                    </>
                  )}
                </div>

                {/* Criteria Sub-points */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Scoring Criteria ({phase.criteria.length})
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => addCriterion(pIdx)}>
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      Add Sub-Point
                    </Button>
                  </div>
                  {phase.criteria.map((crit, cIdx) => (
                    <div
                      key={`${cIdx}-${crit.id || "new"}`}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-lg border border-slate-200/80"
                    >
                      <div className="sm:col-span-6">
                        <Input
                          value={crit.title}
                          onChange={(e) => updateCriterion(pIdx, cIdx, { title: e.target.value })}
                          placeholder="Criterion title"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          type="number"
                          min={1}
                          max={100}
                          value={crit.maxMarks}
                          onChange={(e) =>
                            updateCriterion(pIdx, cIdx, { maxMarks: Number(e.target.value) || 0 })
                          }
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <select
                          value={crit.scoringType}
                          onChange={(e) =>
                            updateCriterion(pIdx, cIdx, {
                              scoringType: e.target.value as "Team" | "Individual",
                            })
                          }
                          className="w-full h-8 text-xs border border-slate-200 rounded-md px-2 bg-white"
                        >
                          <option value="Team">Team (Shared)</option>
                          <option value="Individual">Individual (Per Student)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {phase.criteria.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCriterion(pIdx, cIdx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1 text-xs text-slate-500">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        <span>Changes apply immediately to all active teams on this track until marks are locked.</span>
      </div>
    </div>
  );
};
