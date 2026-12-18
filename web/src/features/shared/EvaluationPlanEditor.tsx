"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Trash2,
  Save,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  FileText,
  Sparkles,
  Calendar,
  Link2,
  Upload,
  Edit3,
  CheckCircle2,
} from "lucide-react";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import {
  dynamicEvalApi,
  EvaluationPhaseDto,
  StageDeliverableItemDto,
  TrackEvaluationPlanDto,
} from "@/lib/api/dynamicEvalApi";
import { showToast } from "@/lib/toast";

interface EvaluationPlanEditorProps {
  trackId: string;
  trackName?: string;
  onSaved?: (plan: TrackEvaluationPlanDto) => void;
}

const makeDeliverable = (
  title: string,
  kind: "File" | "Link" = "File",
  allowedFormats = "pdf",
  isRequired = true
): StageDeliverableItemDto => ({
  id: `del-${Math.random().toString(36).slice(2, 10)}`,
  title,
  kind,
  allowedFormats,
  isRequired,
});

const PRESET_MINOR_DEFAULT: EvaluationPhaseDto[] = [
  {
    orderIndex: 1,
    name: "Proposal & Synopsis",
    evaluatorType: "FacultyGuide",
    isGraded: false,
    requiresDeliverable: true,
    deliverableLabel: "Project Proposal",
    allowedFileTypes: "pdf",
    deliverables: [makeDeliverable("Project Proposal (PDF)", "File", "pdf", true)],
    maxMarks: 0,
    criteria: [],
  },
  {
    orderIndex: 2,
    name: "Architecture & Design Review",
    evaluatorType: "FacultyGuide",
    isGraded: true,
    requiresDeliverable: true,
    deliverableLabel: "Design & Diagrams",
    allowedFileTypes: "png,jpg,jpeg,svg,pdf",
    deliverables: [
      makeDeliverable("System Architecture & ER Diagrams", "File", "png,jpg,jpeg,svg,pdf", true),
      makeDeliverable("Figma / Design Prototype Link", "Link", "url", false),
    ],
    maxMarks: 30,
    criteria: [
      { orderIndex: 1, title: "System architecture & feasibility", maxMarks: 15, scoringType: "Team" },
      { orderIndex: 2, title: "Individual design understanding", maxMarks: 15, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 3,
    name: "Mid-Term Implementation",
    evaluatorType: "VivaPanel",
    isGraded: true,
    requiresDeliverable: true,
    deliverableLabel: "Progress Deck & Repo",
    allowedFileTypes: "pdf,ppt,pptx",
    deliverables: [
      makeDeliverable("Progress Presentation (PPT/PDF)", "File", "pdf,ppt,pptx", true),
      makeDeliverable("GitHub Repository URL", "Link", "url", true),
    ],
    maxMarks: 30,
    criteria: [
      { orderIndex: 1, title: "Working prototype & integration", maxMarks: 15, scoringType: "Team" },
      { orderIndex: 2, title: "Individual module contribution", maxMarks: 15, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 4,
    name: "Final Report & Viva",
    evaluatorType: "VivaPanel",
    isGraded: true,
    requiresDeliverable: true,
    deliverableLabel: "Final Report & Demo",
    allowedFileTypes: "pdf",
    deliverables: [
      makeDeliverable("Final Project Report (PDF)", "File", "pdf", true),
      makeDeliverable("Live Demo / Video URL", "Link", "url", false),
    ],
    maxMarks: 40,
    criteria: [
      { orderIndex: 1, title: "Final solution & documentation", maxMarks: 15, scoringType: "Team" },
      { orderIndex: 2, title: "Individual technical viva", maxMarks: 25, scoringType: "Individual" },
    ],
  },
];

const PRESET_3_STAGE: EvaluationPhaseDto[] = [
  {
    orderIndex: 1,
    name: "Synopsis & Problem Approval",
    evaluatorType: "FacultyGuide",
    isGraded: true,
    requiresDeliverable: true,
    deliverableLabel: "Synopsis PDF",
    allowedFileTypes: "pdf",
    deliverables: [makeDeliverable("Project Synopsis (PDF)", "File", "pdf", true)],
    maxMarks: 20,
    criteria: [
      { orderIndex: 1, title: "Problem clarity & scope", maxMarks: 10, scoringType: "Team" },
      { orderIndex: 2, title: "Individual preparedness", maxMarks: 10, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 2,
    name: "Mid-Term Progress Demo",
    evaluatorType: "FacultyGuide",
    isGraded: true,
    requiresDeliverable: true,
    deliverableLabel: "Mid-Term Presentation",
    allowedFileTypes: "pdf,ppt,pptx",
    deliverables: [
      makeDeliverable("Mid-Term Slides (PPT/PDF)", "File", "pdf,ppt,pptx", true),
      makeDeliverable("GitHub Repository Link", "Link", "url", true),
    ],
    maxMarks: 30,
    criteria: [
      { orderIndex: 1, title: "Build progress & code quality", maxMarks: 15, scoringType: "Team" },
      { orderIndex: 2, title: "Individual contribution", maxMarks: 15, scoringType: "Individual" },
    ],
  },
  {
    orderIndex: 3,
    name: "Final Viva & Report",
    evaluatorType: "VivaPanel",
    isGraded: true,
    requiresDeliverable: true,
    deliverableLabel: "Final Report PDF",
    allowedFileTypes: "pdf",
    deliverables: [makeDeliverable("Final Project Report (PDF)", "File", "pdf", true)],
    maxMarks: 50,
    criteria: [
      { orderIndex: 1, title: "Final working demo & report", maxMarks: 20, scoringType: "Team" },
      { orderIndex: 2, title: "Individual viva & defense", maxMarks: 30, scoringType: "Individual" },
    ],
  },
];

function normalizePhase(p: EvaluationPhaseDto): EvaluationPhaseDto {
  const isGraded = p.isGraded !== undefined ? p.isGraded : (p.criteria?.length ?? 0) > 0;
  let deliverables = p.deliverables ? [...p.deliverables] : [];
  if (deliverables.length === 0 && p.requiresDeliverable) {
    deliverables = [
      makeDeliverable(p.deliverableLabel || `${p.name} Deliverable`, "File", p.allowedFileTypes || "pdf", true),
    ];
  }
  return {
    ...p,
    isGraded,
    deliverables,
    criteria: p.criteria ? p.criteria.map((c) => ({ ...c })) : [],
  };
}

export const EvaluationPlanEditor: React.FC<EvaluationPlanEditorProps> = ({
  trackId,
  onSaved,
}) => {
  const queryClient = useQueryClient();
  const [phases, setPhases] = useState<EvaluationPhaseDto[]>([]);
  const [savedPhases, setSavedPhases] = useState<EvaluationPhaseDto[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const planQuery = useQuery({
    queryKey: ["track", "evaluation-plan", trackId],
    queryFn: () => dynamicEvalApi.getTrackPlan(trackId),
    enabled: Boolean(trackId),
  });

  const loading = planQuery.isLoading;

  useEffect(() => {
    if (planQuery.error) {
      setError((planQuery.error as Error)?.message || "Could not load stages & evaluation plan.");
      return;
    }
    if (!planQuery.data) return;
    setError(null);
    const loaded = (planQuery.data.phases ?? []).map(normalizePhase);
    setPhases(loaded);
    setSavedPhases(loaded.map(normalizePhase));
    setIsEditing(loaded.length === 0);
    setExpandedIdx(loaded.length > 0 ? 0 : null);
  }, [planQuery.data, planQuery.error]);

  const totalMarks = phases.reduce(
    (sum, p) =>
      p.isGraded === false
        ? sum
        : sum + p.criteria.reduce((cSum, c) => cSum + (Number(c.maxMarks) || 0), 0),
    0
  );

  const teamMarks = phases.reduce(
    (sum, p) =>
      p.isGraded === false
        ? sum
        : sum +
          p.criteria
            .filter((c) => c.scoringType === "Team")
            .reduce((cSum, c) => cSum + (Number(c.maxMarks) || 0), 0),
    0
  );

  const individualMarks = phases.reduce(
    (sum, p) =>
      p.isGraded === false
        ? sum
        : sum +
          p.criteria
            .filter((c) => c.scoringType === "Individual")
            .reduce((cSum, c) => cSum + (Number(c.maxMarks) || 0), 0),
    0
  );

  const addPhase = () => {
    const nextIdx = phases.length;
    setPhases((prev) => [
      ...prev,
      {
        orderIndex: prev.length + 1,
        name: "",
        evaluatorType: "FacultyGuide",
        isGraded: true,
        requiresDeliverable: true,
        deliverableLabel: null,
        allowedFileTypes: "pdf",
        deliverables: [makeDeliverable("", "File", "pdf", true)],
        maxMarks: 0,
        criteria: [{ orderIndex: 1, title: "", maxMarks: 0, scoringType: "Team" }],
      },
    ]);
    setExpandedIdx(nextIdx);
  };

  const removePhase = (phaseIdx: number) => {
    setPhases((prev) =>
      prev.filter((_, i) => i !== phaseIdx).map((p, idx) => ({ ...p, orderIndex: idx + 1 }))
    );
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

  const toggleGraded = (phaseIdx: number, isGraded: boolean) => {
    setPhases((prev) =>
      prev.map((p, i) => {
        if (i !== phaseIdx) return p;
        const criteria =
          isGraded && p.criteria.length === 0
            ? [{ orderIndex: 1, title: "", maxMarks: 0, scoringType: "Team" as const }]
            : p.criteria;
        return { ...p, isGraded, criteria };
      })
    );
  };

  const addDeliverable = (phaseIdx: number) => {
    setPhases((prev) =>
      prev.map((p, i) => {
        if (i !== phaseIdx) return p;
        const list = [...(p.deliverables ?? []), makeDeliverable("", "File", "pdf", true)];
        return { ...p, requiresDeliverable: true, deliverables: list };
      })
    );
  };

  const updateDeliverable = (
    phaseIdx: number,
    delIdx: number,
    patch: Partial<StageDeliverableItemDto>
  ) => {
    setPhases((prev) =>
      prev.map((p, i) => {
        if (i !== phaseIdx) return p;
        const list = (p.deliverables ?? []).map((d, j) => (j === delIdx ? { ...d, ...patch } : d));
        return { ...p, deliverables: list };
      })
    );
  };

  const removeDeliverable = (phaseIdx: number, delIdx: number) => {
    setPhases((prev) =>
      prev.map((p, i) => {
        if (i !== phaseIdx) return p;
        const list = (p.deliverables ?? []).filter((_, j) => j !== delIdx);
        return { ...p, requiresDeliverable: list.length > 0, deliverables: list };
      })
    );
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
                  maxMarks: 0,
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
          ? {
              ...p,
              criteria: p.criteria
                .filter((_, j) => j !== critIdx)
                .map((c, j) => ({ ...c, orderIndex: j + 1 })),
            }
          : p
      )
    );
  };

  const applyPreset = (preset: EvaluationPhaseDto[]) => {
    setPhases(preset.map(normalizePhase));
    setExpandedIdx(0);
    setError(null);
    showToast("Sample loaded. Customize as needed and click Save Plan.", "info");
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  const nextDayStr = (dateStr?: string | null) => {
    if (!dateStr) return undefined;
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return undefined;
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  };

  const validatePlan = (): { message: string; stageIdx: number } | null => {
    if (phases.length === 0) return { message: "At least one stage is required.", stageIdx: 0 };
    const seenNames = new Set<string>();

    for (let i = 0; i < phases.length; i++) {
      const p = phases[i];
      const stageLabel = p.name.trim() ? `Stage ${i + 1} ("${p.name.trim()}")` : `Stage ${i + 1}`;

      if (p.name.trim().length < 2) {
        return { message: `${stageLabel}: Stage Title is required (min 2 characters).`, stageIdx: i };
      }
      const normName = p.name.trim().toLowerCase();
      if (seenNames.has(normName)) {
        return { message: `${stageLabel}: Stage Title must be unique.`, stageIdx: i };
      }
      seenNames.add(normName);

      if (!p.startDateUtc) {
        return { message: `${stageLabel}: Start Date is required.`, stageIdx: i };
      }
      if (!p.dueDateUtc) {
        return { message: `${stageLabel}: End / Due Date is required.`, stageIdx: i };
      }

      const startDay = p.startDateUtc.slice(0, 10);
      const endDay = p.dueDateUtc.slice(0, 10);

      if (!p.id && startDay < todayStr) {
        return { message: `${stageLabel}: Start Date cannot be in the past.`, stageIdx: i };
      }
      if (endDay <= startDay) {
        return { message: `${stageLabel}: End / Due Date must be after Start Date.`, stageIdx: i };
      }
      if (i > 0 && phases[i - 1].startDateUtc) {
        const prevStartDay = phases[i - 1].startDateUtc!.slice(0, 10);
        if (startDay < prevStartDay) {
          return {
            message: `${stageLabel}: Start Date cannot be earlier than Stage ${i}'s Start Date.`,
            stageIdx: i,
          };
        }
      }

      const dels = p.deliverables ?? [];
      for (let dIdx = 0; dIdx < dels.length; dIdx++) {
        if (dels[dIdx].title.trim().length < 2) {
          return {
            message: `${stageLabel}: Deliverable ${dIdx + 1} title is required (min 2 characters).`,
            stageIdx: i,
          };
        }
      }

      if (p.isGraded !== false) {
        if (p.criteria.length === 0) {
          return {
            message: `${stageLabel}: Graded stage must have at least one criterion (or turn off Grading).`,
            stageIdx: i,
          };
        }
        for (let j = 0; j < p.criteria.length; j++) {
          const c = p.criteria[j];
          if (c.title.trim().length < 2) {
            return {
              message: `${stageLabel}: Criterion ${j + 1} title is required (min 2 characters).`,
              stageIdx: i,
            };
          }
          if (!Number.isFinite(c.maxMarks) || c.maxMarks <= 0) {
            return {
              message: `${stageLabel}: Marks for "${c.title.trim()}" must be greater than 0.`,
              stageIdx: i,
            };
          }
        }
      }
    }
    return null;
  };

  const handleSave = async () => {
    const validation = validatePlan();
    if (validation) {
      setError(validation.message);
      setExpandedIdx(validation.stageIdx);
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const payload = phases.map((p, idx) => {
        const deliverables = p.deliverables ?? [];
        const firstFile = deliverables.find((d) => d.kind === "File");
        return {
          ...p,
          orderIndex: idx + 1,
          isGraded: p.isGraded !== false,
          requiresDeliverable: deliverables.length > 0,
          deliverableLabel: deliverables.map((d) => d.title.trim()).join(", ") || null,
          allowedFileTypes: firstFile?.allowedFormats || p.allowedFileTypes || "pdf",
          deliverables,
          criteria: p.isGraded === false ? [] : p.criteria,
        };
      });
      const isUpdating = savedPhases.length > 0;
      const saved = await dynamicEvalApi.saveTrackPlan(trackId, payload);
      queryClient.setQueryData(["track", "evaluation-plan", trackId], saved);
      const normalized = (saved.phases ?? []).map(normalizePhase);
      setPhases(normalized);
      setSavedPhases(normalized.map(normalizePhase));
      setIsEditing(false);
      showToast(
        isUpdating ? "Stages & evaluation plan updated." : "Stages & evaluation plan saved.",
        "success"
      );
      onSaved?.(saved);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || (err as Error)?.message || "Could not save stages & evaluation plan.");
    } finally {
      setSaving(false);
    }
  };

  const formatDateRange = (start?: string | null, end?: string | null) => {
    if (!start && !end) return "Dates not set";
    const fmt = (iso: string) =>
      new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    if (start && end) return `${fmt(start)} – ${fmt(end)}`;
    if (start) return `From ${fmt(start)}`;
    return `Due ${fmt(end!)}`;
  };

  const isSyncingInitialData = Boolean(
    planQuery.data &&
      phases.length === 0 &&
      savedPhases.length === 0 &&
      !isEditing &&
      (planQuery.data.phases?.length ?? 0) > 0
  );

  if (loading || isSyncingInitialData) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="h-5 w-24 rounded-full bg-emerald-100" />
            <div className="h-5 w-16 rounded-full bg-slate-100" />
            <div className="h-5 w-28 rounded-full bg-slate-100" />
          </div>
          <div className="h-8 w-24 rounded-lg bg-slate-200" />
        </div>
        {[1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="h-4 w-48 rounded bg-slate-200" />
              <div className="h-5 w-20 rounded-full bg-slate-100" />
            </div>
            <div className="h-3 w-72 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  if (phases.length === 0) {
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900">Design Stages &amp; Evaluation Flow</h3>
          <p className="text-xs text-slate-500">
            Create submission-only milestones or graded evaluations from scratch, or pick an editable sample to save time.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={addPhase}
            className="text-left rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/30 hover:bg-emerald-50/70 hover:border-emerald-500 p-5 transition-all cursor-pointer group flex flex-col justify-between min-h-[152px]"
          >
            <div className="h-10 w-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
              <Plus className="h-5 w-5" />
            </div>
            <div className="mt-4">
              <div className="text-sm font-bold text-slate-900">Blank Stage</div>
              <p className="text-xs text-slate-500 mt-0.5">
                Start from scratch — add files, links, dates &amp; optional marks.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => applyPreset(PRESET_MINOR_DEFAULT)}
            className="text-left rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:shadow-sm p-5 transition-all cursor-pointer flex flex-col justify-between min-h-[152px]"
          >
            <div className="flex items-center justify-between">
              <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <FileText className="h-5 w-5" />
              </div>
              <Badge variant="neutral" size="sm">Editable Sample</Badge>
            </div>
            <div className="mt-4">
              <div className="text-sm font-bold text-slate-900">Minor 4-Stage</div>
              <p className="text-xs text-slate-500 mt-0.5">
                Proposal (Un-graded) • Design (30) • Mid-Term (30) • Final (40)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => applyPreset(PRESET_3_STAGE)}
            className="text-left rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:shadow-sm p-5 transition-all cursor-pointer flex flex-col justify-between min-h-[152px]"
          >
            <div className="flex items-center justify-between">
              <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Sparkles className="h-5 w-5" />
              </div>
              <Badge variant="neutral" size="sm">Editable Sample</Badge>
            </div>
            <div className="mt-4">
              <div className="text-sm font-bold text-slate-900">3-Stage Standard</div>
              <p className="text-xs text-slate-500 mt-0.5">
                Synopsis (20) • Mid-Term (30) • Final Viva (50)
              </p>
            </div>
          </button>
        </div>
      </div>
    );
  }

  if (phases.length > 0 && !isEditing) {
    return (
      <div className="space-y-4">
        {/* Saved Plan Summary Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Plan Saved
            </span>
            <Badge variant="neutral" size="sm" className="whitespace-nowrap">
              {phases.length} {phases.length === 1 ? "Stage" : "Stages"}
            </Badge>
            <Badge variant="success" size="sm" className="whitespace-nowrap">
              Total: {totalMarks} Marks
            </Badge>
            {totalMarks > 0 && (
              <span className="text-xs text-slate-600 hidden sm:inline whitespace-nowrap">
                Team: <strong className="text-slate-800">{teamMarks}</strong> • Individual:{" "}
                <strong className="text-slate-800">{individualMarks}</strong>
              </span>
            )}
          </div>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Edit3 className="w-3.5 h-3.5" />}
            onClick={() => {
              setError(null);
              setIsEditing(true);
            }}
          >
            Edit Plan
          </Button>
        </div>

        {/* Read-Only Saved Stages */}
        <div className="space-y-3">
          {phases.map((phase, pIdx) => {
            const isGraded = phase.isGraded !== false;
            const phaseSum = isGraded
              ? phase.criteria.reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)
              : 0;
            const deliverables = phase.deliverables ?? [];
            return (
              <div
                key={phase.id || `saved-stage-${pIdx}`}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center justify-center shrink-0">
                      {pIdx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">
                        {phase.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                        <span>
                          {phase.evaluatorType === "VivaPanel" ? "Viva Panel" : "Faculty Guide"}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {formatDateRange(phase.startDateUtc, phase.dueDateUtc)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Badge variant={isGraded ? "success" : "neutral"} size="sm">
                    {isGraded ? `${phaseSum} Marks` : "Un-graded"}
                  </Badge>
                </div>

                {deliverables.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-10">
                    <span className="text-[11px] font-medium text-slate-500">Deliverables:</span>
                    {deliverables.map((d, dIdx) => (
                      <span
                        key={d.id || dIdx}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700"
                      >
                        {d.kind === "Link" ? (
                          <Link2 className="w-3 h-3 text-slate-400" />
                        ) : (
                          <Upload className="w-3 h-3 text-slate-400" />
                        )}
                        {d.title}
                      </span>
                    ))}
                  </div>
                )}

                {isGraded && phase.criteria.length > 0 && (
                  <div className="pl-10 space-y-1">
                    {phase.criteria.map((c, cIdx) => (
                      <div
                        key={c.id || cIdx}
                        className="flex items-center justify-between text-xs text-slate-600 rounded-lg bg-slate-50/70 px-3 py-1.5"
                      >
                        <span>
                          {c.title}{" "}
                          <span className="text-[10px] text-slate-400">
                            ({c.scoringType === "Individual" ? "Individual" : "Team"})
                          </span>
                        </span>
                        <span className="font-semibold text-slate-800">{c.maxMarks} Marks</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Summary & Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral" size="sm">
            {phases.length} {phases.length === 1 ? "Stage" : "Stages"}
          </Badge>
          <Badge variant="success" size="sm">
            Total: {totalMarks} Marks
          </Badge>
          {totalMarks > 0 && (
            <span className="text-xs text-slate-500 hidden sm:inline">
              Team: <strong className="text-slate-700">{teamMarks}</strong> • Individual:{" "}
              <strong className="text-slate-700">{individualMarks}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => {
              setError(null);
              if (savedPhases.length > 0) {
                setPhases(savedPhases.map(normalizePhase));
                setIsEditing(false);
              } else {
                setPhases([]);
              }
            }}
          >
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave} isLoading={saving}>
            <Save className="w-3.5 h-3.5 mr-1" />
            {savedPhases.length > 0 ? "Update Plan" : "Save Plan"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Stages Accordion List */}
      <div className="space-y-3">
        {phases.map((phase, pIdx) => {
          const isGraded = phase.isGraded !== false;
          const phaseSum = isGraded
            ? phase.criteria.reduce((s, c) => s + (Number(c.maxMarks) || 0), 0)
            : 0;
          const delCount = (phase.deliverables ?? []).length;
          const isExpanded = expandedIdx === pIdx;

          return (
            <div
              key={`${pIdx}-${phase.id || "new"}`}
              className={`rounded-xl border bg-white overflow-hidden transition-all ${
                isExpanded
                  ? "border-slate-300 border-l-4 border-l-emerald-600 shadow-sm"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              {/* Stage Header */}
              <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setExpandedIdx(isExpanded ? null : pIdx)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-bold flex items-center justify-center shrink-0">
                    {pIdx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {phase.name || `Stage ${pIdx + 1}`}
                    </div>
                    <div className="text-xs text-slate-500 truncate flex items-center gap-1.5 mt-0.5">
                      <span>{phase.evaluatorType === "VivaPanel" ? "Viva Panel" : "Faculty Guide"}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {formatDateRange(phase.startDateUtc, phase.dueDateUtc)}
                      </span>
                      <span>•</span>
                      <span>
                        {delCount} {delCount === 1 ? "Deliverable" : "Deliverables"}
                      </span>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isGraded ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {isGraded ? `${phaseSum} Marks` : "Un-graded"}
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
                  <button
                    type="button"
                    onClick={() => removePhase(pIdx)}
                    className="p-1 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    title="Delete stage"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedIdx(isExpanded ? null : pIdx)}
                    className="p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    aria-label={isExpanded ? "Collapse stage" : "Expand stage"}
                  >
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Expanded Stage Editor */}
              {isExpanded && (
                <div className="px-4 sm:px-5 pb-5 pt-4 space-y-4 border-t border-slate-100">
                  {/* 1. Stage Name, Reviewer & Window Dates */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    <div className="md:col-span-4">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Stage Title <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        required
                        value={phase.name}
                        onChange={(e) => updatePhase(pIdx, { name: e.target.value })}
                        placeholder="e.g. Architecture & Design Review"
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Reviewer / Evaluator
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
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Start Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        min={
                          !phase.id
                            ? (pIdx > 0 && phases[pIdx - 1].startDateUtc
                                ? phases[pIdx - 1].startDateUtc!.slice(0, 10)
                                : todayStr)
                            : undefined
                        }
                        value={phase.startDateUtc ? phase.startDateUtc.slice(0, 10) : ""}
                        onChange={(e) =>
                          updatePhase(pIdx, {
                            startDateUtc: e.target.value ? `${e.target.value}T00:00:00Z` : null,
                          })
                        }
                        className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-700 outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        End / Due Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        min={nextDayStr(phase.startDateUtc) || todayStr}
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

                  {/* 2. Deliverables (Files + URLs/Links) */}
                  <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-semibold text-slate-800">
                          Student Deliverables
                        </span>
                        <span className="text-[11px] text-slate-400 ml-2">
                          Files (PDF, PPT, Diagrams) or URLs (GitHub, Demo, Figma)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => addDeliverable(pIdx)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Deliverable
                      </button>
                    </div>

                    {(phase.deliverables ?? []).length === 0 ? (
                      <p className="text-xs text-slate-400 py-1">
                        No deliverables required for this stage.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {(phase.deliverables ?? []).map((del, dIdx) => (
                          <div
                            key={del.id || dIdx}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                          >
                            <div className="sm:col-span-5">
                              <Input
                                value={del.title}
                                onChange={(e) =>
                                  updateDeliverable(pIdx, dIdx, { title: e.target.value })
                                }
                                placeholder={
                                  del.kind === "Link"
                                    ? "e.g. GitHub Repository URL"
                                    : "e.g. Architecture Diagram / Report"
                                }
                                className="h-9 text-xs bg-white"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <select
                                value={del.kind}
                                onChange={(e) => {
                                  const kind = e.target.value as "File" | "Link";
                                  updateDeliverable(pIdx, dIdx, {
                                    kind,
                                    allowedFormats: kind === "Link" ? "url" : "pdf",
                                  });
                                }}
                                className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-700 outline-none focus:border-emerald-600"
                              >
                                <option value="File">File Upload</option>
                                <option value="Link">URL / Link</option>
                              </select>
                            </div>
                            <div className="sm:col-span-3">
                              {del.kind === "File" ? (
                                <select
                                  value={del.allowedFormats}
                                  onChange={(e) =>
                                    updateDeliverable(pIdx, dIdx, { allowedFormats: e.target.value })
                                  }
                                  className="w-full h-9 text-xs border border-slate-200 rounded-lg px-2.5 bg-white text-slate-700 outline-none focus:border-emerald-600"
                                >
                                  <option value="pdf">PDF (.pdf)</option>
                                  <option value="pdf,ppt,pptx">PDF / PPT</option>
                                  <option value="png,jpg,jpeg,svg,pdf">Diagrams &amp; PDF</option>
                                  <option value="pdf,ppt,pptx,png,jpg,jpeg">All Docs &amp; Diagrams</option>
                                </select>
                              ) : (
                                <div className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-500 flex items-center gap-1.5">
                                  <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="truncate">https:// link</span>
                                </div>
                              )}
                            </div>
                            <div className="sm:col-span-1 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => removeDeliverable(pIdx, dIdx)}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                title="Remove deliverable"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 3. Grading / Marks (Optional per stage) */}
                  <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isGraded}
                          onChange={(e) => toggleGraded(pIdx, e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        Include Marks / Grading
                      </label>

                      {isGraded ? (
                        <button
                          type="button"
                          onClick={() => addCriterion(pIdx)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Criterion
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Submission &amp; approval only (0 marks)
                        </span>
                      )}
                    </div>

                    {isGraded && (
                      <div className="space-y-2">
                        <div className="hidden sm:grid sm:grid-cols-12 gap-2.5 text-[11px] font-medium text-slate-500">
                          <div className="sm:col-span-6">Criterion</div>
                          <div className="sm:col-span-2 text-center">Marks</div>
                          <div className="sm:col-span-3">Scope</div>
                          <div className="sm:col-span-1" />
                        </div>

                        {phase.criteria.map((crit, cIdx) => (
                          <div
                            key={cIdx}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                          >
                            <div className="sm:col-span-6">
                              <Input
                                value={crit.title}
                                onChange={(e) => updateCriterion(pIdx, cIdx, { title: e.target.value })}
                                placeholder="e.g. Problem definition and relevance"
                                className="h-9 text-xs bg-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <Input
                                type="number"
                                min={1}
                                max={100}
                                placeholder="Marks"
                                value={crit.maxMarks > 0 ? crit.maxMarks : ""}
                                onChange={(e) => {
                                  const raw = Number(e.target.value);
                                  const sanitized =
                                    e.target.value === ""
                                      ? 0
                                      : Number.isFinite(raw)
                                      ? Math.max(0, Math.min(100, raw))
                                      : 0;
                                  updateCriterion(pIdx, cIdx, { maxMarks: sanitized });
                                }}
                                className="h-9 text-xs text-center font-semibold bg-white"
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
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Add Stage Trigger */}
      <button
        type="button"
        onClick={addPhase}
        className="w-full py-3 rounded-xl border-2 border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/30 text-xs font-semibold text-slate-600 hover:text-emerald-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        Add Stage
      </button>
    </div>
  );
};
