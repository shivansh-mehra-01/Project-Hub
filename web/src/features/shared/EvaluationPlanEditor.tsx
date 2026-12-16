"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  Save,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  AlertCircle,
} from "lucide-react";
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

const PRESET_MINOR_DEFAULT: EvaluationPhaseDto[] = [
  {
    orderIndex: 1,
    name: "Project Proposal & Planning",
    evaluatorType: "FacultyGuide",
    requiresDeliverable: true,
    deliverableLabel: "Project Proposal",
    allowedFileTypes: "pdf",
    maxMarks: 10,
    criteria: [
      { orderIndex: 1, title: "Problem definition and relevance", maxMarks: 3, scoringType: "Team" },
      { orderIndex: 2, title: "Proposed solution and feasibility", maxMarks: 3, scoringType: "Team" },
      { orderIndex: 3, title: "Understanding of problem and objectives", maxMarks: 2, scoringType: "Individual" },
      { orderIndex: 4, title: "Individual responsibilities and planned contribution", maxMarks: 2, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 2,
    name: "Design & Mid-Semester Review",
    evaluatorType: "VivaPanel",
    requiresDeliverable: true,
    deliverableLabel: "Design and Progress Report",
    allowedFileTypes: "pdf",
    maxMarks: 25,
    criteria: [
      { orderIndex: 1, title: "System architecture and design quality", maxMarks: 6, scoringType: "Team" },
      { orderIndex: 2, title: "Requirements analysis and design decisions", maxMarks: 4, scoringType: "Team" },
      { orderIndex: 3, title: "Technical progress and initial implementation", maxMarks: 4, scoringType: "Team" },
      { orderIndex: 4, title: "Individual understanding of architecture and design", maxMarks: 5, scoringType: "Individual" },
      { orderIndex: 5, title: "Individual contribution demonstrated so far", maxMarks: 3, scoringType: "Individual" },
      { orderIndex: 6, title: "Response to technical questions", maxMarks: 3, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 3,
    name: "Implementation & Testing Review",
    evaluatorType: "FacultyGuide",
    requiresDeliverable: true,
    deliverableLabel: "Implementation and Testing Report",
    allowedFileTypes: "pdf",
    maxMarks: 25,
    criteria: [
      { orderIndex: 1, title: "Implementation completeness and integration", maxMarks: 8, scoringType: "Team" },
      { orderIndex: 2, title: "Testing and functional correctness", maxMarks: 5, scoringType: "Team" },
      { orderIndex: 3, title: "Code/design quality and maintainability", maxMarks: 2, scoringType: "Team" },
      { orderIndex: 4, title: "Individual module implementation", maxMarks: 6, scoringType: "Individual" },
      { orderIndex: 5, title: "Individual debugging and problem-solving ability", maxMarks: 4, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 4,
    name: "Final Demonstration & Viva",
    evaluatorType: "VivaPanel",
    requiresDeliverable: true,
    deliverableLabel: "Final Project Report",
    allowedFileTypes: "pdf",
    maxMarks: 40,
    criteria: [
      { orderIndex: 1, title: "Final functionality and completeness", maxMarks: 8, scoringType: "Team" },
      { orderIndex: 2, title: "Demonstration and working solution", maxMarks: 4, scoringType: "Team" },
      { orderIndex: 3, title: "Documentation quality", maxMarks: 3, scoringType: "Team" },
      { orderIndex: 4, title: "Individual technical viva", maxMarks: 12, scoringType: "Individual" },
      { orderIndex: 5, title: "Individual understanding of implemented modules", maxMarks: 8, scoringType: "Individual" },
      { orderIndex: 6, title: "Individual ability to explain limitations and future improvements", maxMarks: 5, scoringType: "Individual" },
    ],
  },
];

const PRESET_3_STAGE: EvaluationPhaseDto[] = [
  {
    orderIndex: 1,
    name: "Synopsis & Design",
    evaluatorType: "FacultyGuide",
    requiresDeliverable: true,
    deliverableLabel: "Synopsis PDF",
    allowedFileTypes: "pdf",
    maxMarks: 20,
    criteria: [
      { orderIndex: 1, title: "Problem Clarity & Scope", maxMarks: 10, scoringType: "Team" },
      { orderIndex: 2, title: "System Architecture & Design", maxMarks: 10, scoringType: "Team" },
    ],
  },
  {
    orderIndex: 2,
    name: "Mid-Term Review",
    evaluatorType: "FacultyGuide",
    requiresDeliverable: true,
    deliverableLabel: "Mid-Term Presentation",
    allowedFileTypes: "pdf,ppt,pptx",
    maxMarks: 30,
    criteria: [
      { orderIndex: 1, title: "Implementation Progress", maxMarks: 15, scoringType: "Team" },
      { orderIndex: 2, title: "Individual Module Ownership", maxMarks: 15, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 3,
    name: "Final Viva & Report",
    evaluatorType: "VivaPanel",
    requiresDeliverable: true,
    deliverableLabel: "Final Project Report",
    allowedFileTypes: "pdf",
    maxMarks: 50,
    criteria: [
      { orderIndex: 1, title: "Final Working Solution & Report", maxMarks: 20, scoringType: "Team" },
      { orderIndex: 2, title: "Viva Defense & Technical Q&A", maxMarks: 30, scoringType: "Individual" },
    ],
  },
];

export const EvaluationPlanEditor: React.FC<EvaluationPlanEditorProps> = ({
  trackId,
  onSaved,
}) => {
  const [phases, setPhases] = useState<EvaluationPhaseDto[]>([]);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);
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
        const loaded = plan.phases && plan.phases.length > 0 ? plan.phases : PRESET_MINOR_DEFAULT;
        setPhases(loaded);
        setExpandedIdx(0);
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

  const isMarksValid = totalMarks === 100;

  const addPhase = () => {
    const nextIdx = phases.length;
    setPhases((prev) => [
      ...prev,
      {
        orderIndex: prev.length + 1,
        name: `Phase ${prev.length + 1}`,
        evaluatorType: "FacultyGuide",
        requiresDeliverable: true,
        deliverableLabel: `Phase ${prev.length + 1} Report`,
        allowedFileTypes: "pdf",
        maxMarks: 10,
        criteria: [{ orderIndex: 1, title: "Core Assessment", maxMarks: 10, scoringType: "Team" }],
      },
    ]);
    setExpandedIdx(nextIdx);
  };

  const removePhase = (phaseIdx: number) => {
    if (phases.length <= 1) return;
    setPhases((prev) => prev.filter((_, i) => i !== phaseIdx));
    setExpandedIdx((prev) =>
      prev === phaseIdx ? null : prev !== null && prev > phaseIdx ? prev - 1 : prev
    );
  };

  const movePhase = (phaseIdx: number, dir: -1 | 1) => {
    const target = phaseIdx + dir;
    if (target < 0 || target >= phases.length) return;
    setPhases((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(phaseIdx, 1);
      copy.splice(target, 0, item);
      return copy.map((p, idx) => ({ ...p, orderIndex: idx + 1 }));
    });
    setExpandedIdx(target);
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
                  title: "",
                  maxMarks: 5,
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
        i === phaseIdx && p.criteria.length > 1
          ? { ...p, criteria: p.criteria.filter((_, j) => j !== critIdx) }
          : p
      )
    );
  };

  const applyPreset = (preset: EvaluationPhaseDto[]) => {
    setPhases(preset.map((p) => ({ ...p, criteria: p.criteria.map((c) => ({ ...c })) })));
    setExpandedIdx(0);
    setError(null);
    showToast("Template applied. Click Save Plan to persist.", "info");
  };

  const validatePlan = (): string | null => {
    if (phases.length === 0) return "At least one evaluation phase is required.";
    for (let i = 0; i < phases.length; i++) {
      const p = phases[i];
      if (!p.name.trim()) return `Phase ${i + 1} must have a name.`;
      if (p.requiresDeliverable && !(p.deliverableLabel || "").trim()) {
        return `Phase ${i + 1} requires a document name when Student Upload Required is enabled.`;
      }
      if (p.criteria.length === 0) return `Phase ${i + 1} must have at least one criterion.`;
      for (let j = 0; j < p.criteria.length; j++) {
        const c = p.criteria[j];
        if (!c.title.trim()) return `Criterion ${j + 1} in "${p.name}" needs a name.`;
        if (!Number.isFinite(c.maxMarks) || c.maxMarks <= 0) {
          return `Criterion "${c.title}" in "${p.name}" must have positive marks.`;
        }
      }
    }
    if (totalMarks !== 100) {
      return `Total allocated marks must equal 100 (currently ${totalMarks}/100).`;
    }
    return null;
  };

  const handleSave = async () => {
    const validationError = validatePlan();
    if (validationError) {
      setError(validationError);
      return;
    }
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
      <div className="rounded-xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
        Loading evaluation plan...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Evaluation Plan Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={isMarksValid ? "success" : "warning"} size="sm">
            Total Allocated Marks: {totalMarks} / 100
          </Badge>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
            <span>Templates:</span>
            <button
              type="button"
              onClick={() => applyPreset(PRESET_MINOR_DEFAULT)}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              Minor Default (10/25/25/40)
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => applyPreset(PRESET_3_STAGE)}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              3-Stage (20/30/50)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={addPhase}>
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Evaluation Phase
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            isLoading={saving}
            disabled={!isMarksValid}
            title={!isMarksValid ? "Total allocated marks must equal 100 before saving" : undefined}
          >
            <Save className="w-3.5 h-3.5 mr-1" />
            Save Plan
          </Button>
        </div>
      </div>

      {/* 100-Mark Validation Feedback */}
      {!isMarksValid && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            Total marks across all phases currently equal <strong>{totalMarks}</strong>. Adjust
            criteria marks so the total equals <strong>100</strong> before saving.
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Compact Phase Accordion List (Only 1 expanded at a time) */}
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
        {phases.map((phase, pIdx) => {
          const phaseSum = phase.criteria.reduce((s, c) => s + (Number(c.maxMarks) || 0), 0);
          const isExpanded = expandedIdx === pIdx;

          return (
            <div key={`${pIdx}-${phase.id || "new"}`}>
              {/* Collapsed / Summary Header */}
              <div
                className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 transition ${
                  isExpanded ? "bg-emerald-50/30" : "hover:bg-slate-50/70"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedIdx(isExpanded ? null : pIdx)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {pIdx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      Phase {pIdx + 1} · {phase.name || "Untitled Phase"}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {phase.evaluatorType === "VivaPanel" ? "Viva Panel" : "Faculty Guide"}
                      {phase.requiresDeliverable && phase.deliverableLabel
                        ? ` · ${phase.deliverableLabel}`
                        : ""}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {phaseSum} Marks
                  </span>
                  <button
                    type="button"
                    disabled={pIdx === 0}
                    onClick={() => movePhase(pIdx, -1)}
                    className="p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={pIdx === phases.length - 1}
                    onClick={() => movePhase(pIdx, 1)}
                    className="p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {phases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePhase(pIdx)}
                      className="p-1 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Delete phase"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setExpandedIdx(isExpanded ? null : pIdx)}
                    className="p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    aria-label={isExpanded ? "Collapse phase" : "Expand phase"}
                  >
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Expanded State: A. Basic Configuration, B. Student Document, C. Scoring Criteria */}
              {isExpanded && (
                <div className="px-5 sm:px-6 py-5 space-y-6 border-t border-slate-100 bg-white">
                  {/* A. Basic Configuration */}
                  <div className="space-y-3">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      A. Basic Configuration
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-5">
                        <label className="block text-xs font-medium text-slate-600 mb-1.5">
                          Phase Name
                        </label>
                        <Input
                          value={phase.name}
                          onChange={(e) => updatePhase(pIdx, { name: e.target.value })}
                          placeholder="e.g. Project Proposal & Planning"
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-xs font-medium text-slate-600 mb-1.5">
                          Evaluator Role
                        </label>
                        <select
                          value={phase.evaluatorType}
                          onChange={(e) =>
                            updatePhase(pIdx, {
                              evaluatorType: e.target.value as EvaluationPhaseDto["evaluatorType"],
                            })
                          }
                          className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-700 outline-none focus:border-emerald-600"
                        >
                          <option value="FacultyGuide">Faculty Guide</option>
                          <option value="VivaPanel">Viva Panel</option>
                        </select>
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-xs font-medium text-slate-600 mb-1.5">
                          Due Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={phase.dueDateUtc ? phase.dueDateUtc.slice(0, 10) : ""}
                          onChange={(e) =>
                            updatePhase(pIdx, {
                              dueDateUtc: e.target.value ? `${e.target.value}T23:59:59Z` : null,
                            })
                          }
                          className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-700 outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>
                  </div>

                  {/* B. Student Document */}
                  <div className="space-y-3 pt-4 border-t border-slate-100">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      B. Student Document
                    </h4>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={phase.requiresDeliverable}
                        onChange={(e) => updatePhase(pIdx, { requiresDeliverable: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      Student Upload Required
                    </label>
                    {phase.requiresDeliverable && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                        <div className="sm:col-span-7">
                          <label className="block text-xs font-medium text-slate-600 mb-1.5">
                            Document Name
                          </label>
                          <Input
                            value={phase.deliverableLabel || ""}
                            onChange={(e) => updatePhase(pIdx, { deliverableLabel: e.target.value })}
                            placeholder="e.g. Project Proposal"
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-5">
                          <label className="block text-xs font-medium text-slate-600 mb-1.5">
                            Accepted File Format
                          </label>
                          <select
                            value={phase.allowedFileTypes}
                            onChange={(e) => updatePhase(pIdx, { allowedFileTypes: e.target.value })}
                            className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-700 outline-none focus:border-emerald-600"
                          >
                            <option value="pdf">PDF (.pdf)</option>
                            <option value="pdf,ppt,pptx">PDF or Presentation (.pdf, .ppt, .pptx)</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* C. Scoring Criteria */}
                  <div className="space-y-2.5 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        C. Scoring Criteria
                      </h4>
                      <button
                        type="button"
                        onClick={() => addCriterion(pIdx)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Criterion
                      </button>
                    </div>

                    <div className="hidden sm:grid sm:grid-cols-12 gap-3 text-[11px] font-medium text-slate-500 pb-1">
                      <div className="sm:col-span-6">Criterion Name</div>
                      <div className="sm:col-span-2 text-center">Maximum Marks</div>
                      <div className="sm:col-span-3">Scoring Scope</div>
                      <div className="sm:col-span-1" />
                    </div>

                    <div className="space-y-2">
                      {phase.criteria.map((crit, cIdx) => (
                        <div
                          key={`${cIdx}-${crit.id || "new"}`}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                        >
                          <div className="sm:col-span-6">
                            <Input
                              value={crit.title}
                              onChange={(e) => updateCriterion(pIdx, cIdx, { title: e.target.value })}
                              placeholder="e.g. Problem definition and relevance"
                              className="h-9 text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Input
                              type="number"
                              min={1}
                              max={100}
                              value={crit.maxMarks}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                const sanitized = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
                                updateCriterion(pIdx, cIdx, { maxMarks: sanitized });
                              }}
                              className="h-9 text-xs text-center font-semibold"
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
                              className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-700 outline-none focus:border-emerald-600"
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
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                title="Delete criterion"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
