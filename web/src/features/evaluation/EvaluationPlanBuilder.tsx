"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileText,
  Layers,
  Link2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  evalApi,
  EvalItemDto,
  EvalMarkedBy,
  EvalPlanDto,
  EvalScope,
  EvalStageDto,
  EvalSubmissionSlotDto,
  EvalSubmissionType,
} from "@/lib/api/evalApi";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { showToast } from "@/lib/toast";

interface EvaluationPlanBuilderProps {
  trackId: string;
  trackName: string;
  onSaved?: () => void;
}

const BAR_COLORS = ["#047857", "#4F46E5", "#0284C7", "#D97706", "#7C3AED", "#DB2777"];

function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function defaultIso(daysAhead: number, endOfDay = false): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  if (endOfDay) d.setUTCHours(23, 59, 0, 0);
  else d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

function stageSum(stage: EvalStageDto): number {
  return Math.round(stage.items.reduce((s, it) => s + (Number(it.maxMarks) || 0), 0) * 100) / 100;
}

function markedByLabel(v: EvalMarkedBy): string {
  if (v === "Guide") return "Guide";
  if (v === "HodOrCoordinator") return "HOD / Coordinator";
  return "Guide / Coord / HOD";
}

function windowBadge(startIso: string, dueIso: string): { label: string; cls: string } {
  const now = Date.now();
  const s = new Date(startIso).getTime();
  const e = new Date(dueIso).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return { label: "No dates", cls: "bg-red-50 text-red-700" };
  if (now < s) return { label: "Upcoming", cls: "bg-slate-100 text-slate-600" };
  if (now > e) return { label: "Closed", cls: "bg-slate-100 text-slate-500" };
  return { label: "Open", cls: "bg-emerald-50 text-emerald-700" };
}

function clonePlan(plan: EvalPlanDto): EvalPlanDto {
  return {
    ...plan,
    stages: plan.stages.map((s) => ({
      ...s,
      items: s.items.map((i) => ({ ...i })),
      submissionSlots: (s.submissionSlots ?? []).map((sl) => ({ ...sl })),
    })),
  };
}

export const EvaluationPlanBuilder: React.FC<EvaluationPlanBuilderProps> = ({
  trackId,
  trackName,
  onSaved,
}) => {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EvalPlanDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const planQuery = useQuery({
    queryKey: ["eval", "plan", trackId],
    queryFn: () => evalApi.getPlanByTrack(trackId),
    enabled: Boolean(trackId),
  });

  const savedPlan = planQuery.data?.plan ?? null;
  const activeStages = useMemo(
    () => (editing ? draft?.stages ?? [] : savedPlan?.stages ?? []),
    [editing, draft, savedPlan]
  );
  const totalAssigned = useMemo(
    () => Math.round(activeStages.reduce((sum, s) => sum + stageSum(s), 0) * 100) / 100,
    [activeStages]
  );
  const targetMax = Number(editing ? draft?.totalMaxMarks : savedPlan?.totalMaxMarks) || 0;
  const diff = Math.round((targetMax - totalAssigned) * 100) / 100;
  const isBalanced = targetMax > 0 && Math.abs(diff) < 0.001;

  const validationIssues = useMemo(() => {
    const issues: string[] = [];
    if (!draft) return issues;
    if (!draft.title.trim()) issues.push("Plan title is required.");
    if (!targetMax || targetMax <= 0) issues.push("Total marks must be greater than 0.");
    if (draft.stages.length === 0) issues.push("Add at least one stage.");
    if (savedPlan?.status === "Published" && !isBalanced) {
      issues.push(`Published stage marks total (${totalAssigned}) must equal ${targetMax}.`);
    }
    draft.stages.forEach((s, idx) => {
      const label = s.title.trim() || `Stage ${idx + 1}`;
      const sd = toDateInput(s.startDateUtc);
      const ed = toDateInput(s.dueDateUtc);
      if (!s.title.trim()) issues.push(`Stage ${idx + 1}: title is required.`);
      if (!sd || !ed) issues.push(`${label}: start and end dates are required.`);
      else if (sd > ed) issues.push(`${label}: start date cannot be after end date.`);
      if (s.items.length === 0) issues.push(`${label}: add at least one marking item.`);
      s.items.forEach((it, j) => {
        if (!it.title.trim()) issues.push(`${label} → Item ${j + 1}: name is required.`);
        if ((Number(it.maxMarks) || 0) <= 0) issues.push(`${label} → ${it.title || `Item ${j + 1}`}: marks must be > 0.`);
      });
      (s.submissionSlots ?? []).forEach((sl, k) => {
        if (!sl.label.trim()) issues.push(`${label} → Upload ${k + 1}: label is required.`);
      });
    });
    return issues;
  }, [draft, targetMax]);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["eval", "plan", trackId] }),
      queryClient.invalidateQueries({ queryKey: ["eval", "marking-teams", trackId] }),
      queryClient.invalidateQueries({ queryKey: ["eval", "results", trackId] }),
    ]);
  };

  const enterEditExisting = () => {
    if (!savedPlan) return;
    setDraft(clonePlan(savedPlan));
    setEditing(true);
  };

  const handleStartScratch = () => {
    setDraft({
      id: "",
      academicTrackId: trackId,
      title: `${trackName} Evaluation Plan`,
      totalMaxMarks: 100,
      status: "Draft",
      updatedAtUtc: new Date().toISOString(),
      stages: [
        {
          title: "Stage 1: Proposal Review",
          orderIndex: 0,
          maxMarks: 20,
          markedBy: "Guide",
          startDateUtc: defaultIso(0, false),
          dueDateUtc: defaultIso(14, true),
          instructions: "",
          items: [{ title: "Problem Definition & Scope", orderIndex: 0, maxMarks: 20, scope: "Team" }],
          submissionSlots: [],
        },
      ],
    });
    setEditing(true);
  };

  const handleApplyTemplate = async (templateKey: "minor-100" | "major-100") => {
    setBusy(templateKey);
    try {
      const res = await evalApi.applyTemplate(trackId, templateKey);
      await invalidateAll();
      setDraft(clonePlan(res.plan));
      setEditing(true);
      showToast("Template loaded. Customize freely, then save.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load template.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handleCancel = () => {
    setDraft(null);
    setEditing(false);
  };

  const updatePlan = (patch: Partial<EvalPlanDto>) =>
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const updateStage = (idx: number, patch: Partial<EvalStageDto>) =>
    setDraft((prev) =>
      prev ? { ...prev, stages: prev.stages.map((s, i) => (i === idx ? { ...s, ...patch } : s)) } : prev
    );

  const addStage = () =>
    setDraft((prev) => {
      if (!prev) return prev;
      const n = prev.stages.length;
      const offset = n * 15;
      return {
        ...prev,
        stages: [
          ...prev.stages,
          {
            title: `Stage ${n + 1}`,
            orderIndex: n,
            maxMarks: 10,
            markedBy: "Any",
            startDateUtc: defaultIso(offset, false),
            dueDateUtc: defaultIso(offset + 14, true),
            instructions: "",
            items: [{ title: "", orderIndex: 0, maxMarks: 10, scope: "Team" }],
            submissionSlots: [],
          },
        ],
      };
    });

  const moveStage = (idx: number, dir: -1 | 1) =>
    setDraft((prev) => {
      if (!prev) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.stages.length) return prev;
      const next = [...prev.stages];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, stages: next.map((s, i) => ({ ...s, orderIndex: i })) };
    });

  const deleteStage = (idx: number) =>
    setDraft((prev) =>
      prev
        ? { ...prev, stages: prev.stages.filter((_, i) => i !== idx).map((s, i) => ({ ...s, orderIndex: i })) }
        : prev
    );

  const addItem = (stageIdx: number) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            stages: prev.stages.map((s, i) => {
              if (i !== stageIdx) return s;
              const items: EvalItemDto[] = [
                ...s.items,
                { title: "", orderIndex: s.items.length, maxMarks: 10, scope: "Team" },
              ];
              return { ...s, items, maxMarks: items.reduce((a, x) => a + (Number(x.maxMarks) || 0), 0) };
            }),
          }
        : prev
    );

  const updateItem = (stageIdx: number, itemIdx: number, patch: Partial<EvalItemDto>) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            stages: prev.stages.map((s, i) => {
              if (i !== stageIdx) return s;
              const items = s.items.map((it, j) => (j === itemIdx ? { ...it, ...patch } : it));
              return { ...s, items, maxMarks: items.reduce((a, x) => a + (Number(x.maxMarks) || 0), 0) };
            }),
          }
        : prev
    );

  const deleteItem = (stageIdx: number, itemIdx: number) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            stages: prev.stages.map((s, i) => {
              if (i !== stageIdx) return s;
              if (s.items.length <= 1) {
                showToast("Each stage needs at least one marking item.", "error");
                return s;
              }
              const items = s.items.filter((_, j) => j !== itemIdx).map((it, j) => ({ ...it, orderIndex: j }));
              return { ...s, items, maxMarks: items.reduce((a, x) => a + (Number(x.maxMarks) || 0), 0) };
            }),
          }
        : prev
    );

  const addSubmissionSlot = (stageIdx: number, slotType: EvalSubmissionType) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            stages: prev.stages.map((s, i) => {
              if (i !== stageIdx) return s;
              const existing = s.submissionSlots ?? [];
              const next: EvalSubmissionSlotDto = { label: "", slotType, orderIndex: existing.length };
              return { ...s, submissionSlots: [...existing, next] };
            }),
          }
        : prev
    );

  const updateSubmissionSlot = (stageIdx: number, slotIdx: number, patch: Partial<EvalSubmissionSlotDto>) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            stages: prev.stages.map((s, i) =>
              i !== stageIdx
                ? s
                : {
                    ...s,
                    submissionSlots: (s.submissionSlots ?? []).map((sl, j) =>
                      j === slotIdx ? { ...sl, ...patch } : sl
                    ),
                  }
            ),
          }
        : prev
    );

  const deleteSubmissionSlot = (stageIdx: number, slotIdx: number) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            stages: prev.stages.map((s, i) =>
              i !== stageIdx
                ? s
                : {
                    ...s,
                    submissionSlots: (s.submissionSlots ?? [])
                      .filter((_, j) => j !== slotIdx)
                      .map((sl, j) => ({ ...sl, orderIndex: j })),
                  }
            ),
          }
        : prev
    );

  const handleSave = async () => {
    if (!draft) return;
    if (validationIssues.length > 0) {
      showToast(validationIssues[0], "error");
      return;
    }

    setBusy("save");
    try {
      await evalApi.savePlan(trackId, {
        title: draft.title.trim(),
        totalMaxMarks: targetMax,
        stages: draft.stages.map((s, i) => ({
          id: s.id,
          title: s.title.trim(),
          orderIndex: i,
          markedBy: s.markedBy,
          startDateUtc: s.startDateUtc,
          dueDateUtc: s.dueDateUtc,
          instructions: s.instructions ?? "",
          items: s.items.map((it, j) => ({
            id: it.id,
            title: it.title.trim(),
            orderIndex: j,
            maxMarks: Number(it.maxMarks) || 0,
            scope: it.scope,
          })),
          submissionSlots: (s.submissionSlots ?? []).map((sl, k) => ({
            id: sl.id,
            label: sl.label.trim(),
            slotType: sl.slotType,
            orderIndex: k,
          })),
        })),
      });
      await invalidateAll();
      setEditing(false);
      setDraft(null);
      showToast(savedPlan?.status === "Published" ? "Evaluation plan updated." : "Draft saved.", "success");
      onSaved?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save plan.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handlePublish = async () => {
    setBusy("publish");
    try {
      await evalApi.publishPlan(trackId);
      await invalidateAll();
      showToast("Evaluation plan published!", "success");
      onSaved?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to publish plan.", "error");
    } finally {
      setBusy(null);
    }
  };

  if (planQuery.isLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
        Loading evaluation plan...
      </div>
    );
  }

  // ==================== 1. EMPTY STATE ====================
  if (!savedPlan && !editing) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl px-6 py-12">
        <div className="max-w-lg mx-auto text-center space-y-2">
          <ClipboardCheck className="w-7 h-7 mx-auto text-slate-400" />
          <h2 className="text-base font-bold text-slate-900">Create Evaluation Plan</h2>
          <p className="text-sm text-slate-500">
            Start blank or pick a template for <span className="font-medium text-slate-700">{trackName}</span>.
          </p>
        </div>

        <div className="max-w-3xl mx-auto mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={handleStartScratch}
            className="text-left p-5 rounded-xl border border-dashed border-slate-300 hover:border-emerald-600 bg-slate-50/40 hover:bg-white transition-colors cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <Plus className="w-5 h-5 text-slate-600" />
              <div className="text-sm font-semibold text-slate-900">Start from scratch</div>
              <p className="text-xs text-slate-500">Custom stages, dates &amp; marks.</p>
            </div>
            <span className="text-xs font-semibold text-emerald-700">Create →</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleApplyTemplate("minor-100")}
            className="text-left p-5 rounded-xl border border-slate-200 hover:border-emerald-600 bg-white transition-colors cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Sparkles className="w-5 h-5 text-emerald-700" />
                <span className="font-mono text-xs text-slate-500">100m</span>
              </div>
              <div className="text-sm font-semibold text-slate-900">Minor Project</div>
              <p className="text-xs text-slate-500">Synopsis · Mid-Sem · Final Viva</p>
            </div>
            <span className="text-xs font-semibold text-emerald-700">
              {busy === "minor-100" ? "Loading..." : "Use template →"}
            </span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleApplyTemplate("major-100")}
            className="text-left p-5 rounded-xl border border-slate-200 hover:border-indigo-600 bg-white transition-colors cursor-pointer flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Layers className="w-5 h-5 text-indigo-700" />
                <span className="font-mono text-xs text-slate-500">100m</span>
              </div>
              <div className="text-sm font-semibold text-slate-900">Major Project</div>
              <p className="text-xs text-slate-500">5 stages · 100 total marks</p>
            </div>
            <span className="text-xs font-semibold text-indigo-700">
              {busy === "major-100" ? "Loading..." : "Use template →"}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // ==================== 2. MINIMAL FULL-WIDTH OVERVIEW ====================
  if (!editing && savedPlan) {
    return (
      <div className="space-y-5">
        {/* Clean Header Row */}
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <h2 className="text-base font-bold text-slate-900">{savedPlan.title}</h2>
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full ${
                  savedPlan.status === "Published"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {savedPlan.status === "Published" && <CheckCircle2 className="w-3 h-3" />}
                {savedPlan.status}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs text-slate-500">
                {savedPlan.stages.length} stages ·{" "}
                <span className="font-mono font-semibold text-slate-800">
                  {totalAssigned} / {savedPlan.totalMaxMarks}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="secondary"
                onClick={enterEditExisting}
                leftIcon={<Edit3 className="w-3.5 h-3.5" />}
              >
                Edit
              </Button>
              {savedPlan.status === "Draft" && (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busy !== null || !isBalanced}
                  onClick={() => void handlePublish()}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                >
                  {busy === "publish" ? "Publishing..." : "Publish"}
                </Button>
              )}
            </div>
          </div>

          {!isBalanced && savedPlan.status === "Draft" && (
            <div className="text-xs text-amber-700 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Marks total is <span className="font-mono font-semibold">{totalAssigned}</span> /{" "}
                <span className="font-mono font-semibold">{savedPlan.totalMaxMarks}</span> ({diff > 0 ? `${diff} left` : `${Math.abs(diff)} over`}).
              </span>
            </div>
          )}

          {savedPlan.stages.length > 0 && savedPlan.totalMaxMarks > 0 && (
            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
              {savedPlan.stages.map((st, idx) => (
                <div
                  key={st.id || idx}
                  title={`${st.title}: ${stageSum(st)}m`}
                  style={{
                    width: `${Math.max(0, (stageSum(st) / savedPlan.totalMaxMarks) * 100)}%`,
                    backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                  }}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                />
              ))}
            </div>
          )}
        </div>

        {/* Full-Width Responsive 2-Column Stage Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          {savedPlan.stages.map((st, idx) => {
            const win = windowBadge(st.startDateUtc, st.dueDateUtc);
            const slots = st.submissionSlots ?? [];
            return (
              <div
                key={st.id || idx}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 flex items-center justify-between gap-3 border-b border-slate-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-6 h-6 rounded-md text-white font-mono text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">{st.title}</h3>
                        <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${win.cls}`}>
                          {win.label}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        <span className="font-mono">{formatDate(st.startDateUtc)} → {formatDate(st.dueDateUtc)}</span>
                        {" · "}
                        {markedByLabel(st.markedBy)}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900 shrink-0">
                    {stageSum(st)}<span className="text-xs font-normal text-slate-400">m</span>
                  </span>
                </div>

                {slots.length > 0 && (
                  <div className="px-5 py-2.5 bg-slate-50/50 border-b border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
                    {slots.map((sl, k) => (
                      <span
                        key={sl.id || k}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600"
                      >
                        {sl.slotType === "Url" ? (
                          <Link2 className="w-3 h-3 text-indigo-500" />
                        ) : (
                          <FileText className="w-3 h-3 text-emerald-600" />
                        )}
                        {sl.label}
                      </span>
                    ))}
                  </div>
                )}

                <table className="w-full text-left border-collapse text-xs">
                  <tbody className="divide-y divide-slate-100">
                    {st.items.map((it, j) => (
                      <tr key={it.id || j}>
                        <td className="py-2.5 px-5 text-slate-800">{it.title}</td>
                        <td className="py-2.5 px-3 w-24 text-right">
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                              it.scope === "Individual"
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {it.scope}
                          </span>
                        </td>
                        <td className="py-2.5 px-5 w-16 text-right font-mono tabular-nums font-medium text-slate-900">
                          {it.maxMarks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== 3. FULL-WIDTH, 2-COLUMN FOCUSED EDIT MODE ====================
  if (!draft) return null;

  return (
    <div className="space-y-4">
      {/* Sticky Minimal Toolbar */}
      <div className="sticky top-2 z-20 bg-white/95 backdrop-blur border border-slate-200 rounded-xl px-5 py-3.5 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0">
            <div className="space-y-1 flex-1 min-w-[200px] max-w-sm">
              <label className="text-xs font-medium text-slate-600 block">Plan Title</label>
              <Input
                value={draft.title}
                onChange={(e) => updatePlan({ title: e.target.value })}
                placeholder="e.g. Minor Project 2026–27"
                className={`h-9 text-sm bg-white ${!draft.title.trim() ? "border-red-400" : ""}`}
              />
            </div>
            <div className="space-y-1 w-24">
              <label className="text-xs font-medium text-slate-600 block">Total</label>
              <Input
                type="number"
                min={1}
                disabled={savedPlan?.status === "Published"}
                value={draft.totalMaxMarks}
                onChange={(e) => updatePlan({ totalMaxMarks: Number(e.target.value) })}
                className={`h-9 text-sm font-mono text-center bg-white disabled:bg-slate-50 disabled:text-slate-500 ${targetMax <= 0 ? "border-red-400" : ""}`}
              />
            </div>
            <span
              className={`font-mono tabular-nums text-xs font-semibold px-2.5 py-1.5 rounded-full mb-0.5 ${
                isBalanced ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              {totalAssigned} / {targetMax}
              {!isBalanced && targetMax > 0 && (
                <span className="ml-1 font-sans font-normal">
                  ({diff > 0 ? `+${diff}` : `${diff}`})
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy !== null}
              onClick={handleCancel}
              leftIcon={<X className="w-3.5 h-3.5" />}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={busy !== null || validationIssues.length > 0}
              onClick={() => void handleSave()}
            >
              {busy === "save" ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>

        {validationIssues.length > 0 && (
          <div className="text-xs text-red-600 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {validationIssues[0]}
              {validationIssues.length > 1 && ` (+${validationIssues.length - 1} more)`}
            </span>
          </div>
        )}
      </div>

      {/* Stage Editor Cards — Uses Full Width with Side-by-Side Submissions & Items */}
      <div className="space-y-4">
        {draft.stages.map((st, sIdx) => {
          const sd = toDateInput(st.startDateUtc);
          const ed = toDateInput(st.dueDateUtc);
          const dateInvalid = Boolean(sd && ed && sd > ed);
          const slots = st.submissionSlots ?? [];

          return (
            <div
              key={st.id || `edit-stage-${sIdx}`}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              {/* Single-Line Top Bar: # + Title + Start + End + Marked By + Actions */}
              <div className="px-5 py-3.5 bg-slate-50/60 border-b border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                <div className="lg:col-span-4 flex items-end gap-2.5">
                  <span
                    className="w-7 h-9 rounded-md text-white font-mono text-xs font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: BAR_COLORS[sIdx % BAR_COLORS.length] }}
                  >
                    {sIdx + 1}
                  </span>
                  <div className="space-y-1 flex-1 min-w-0">
                    <label className="text-[11px] font-medium text-slate-500 block">Stage Title</label>
                    <Input
                      value={st.title}
                      onChange={(e) => updateStage(sIdx, { title: e.target.value })}
                      placeholder="e.g. Mid-Sem Review"
                      className={`h-9 text-sm font-medium bg-white ${!st.title.trim() ? "border-red-400" : ""}`}
                    />
                  </div>
                </div>

                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 block">Start Date</label>
                  <Input
                    type="date"
                    value={sd}
                    onChange={(e) =>
                      updateStage(sIdx, {
                        startDateUtc: e.target.value ? new Date(`${e.target.value}T00:00:00Z`).toISOString() : "",
                      })
                    }
                    className={`h-9 text-xs font-mono bg-white ${!sd || dateInvalid ? "border-red-400" : ""}`}
                  />
                </div>

                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 block">End Date</label>
                  <Input
                    type="date"
                    value={ed}
                    onChange={(e) =>
                      updateStage(sIdx, {
                        dueDateUtc: e.target.value ? new Date(`${e.target.value}T23:59:00Z`).toISOString() : "",
                      })
                    }
                    className={`h-9 text-xs font-mono bg-white ${!ed || dateInvalid ? "border-red-400" : ""}`}
                  />
                </div>

                <div className="lg:col-span-2 space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 block">Marked By</label>
                  <select
                    value={st.markedBy}
                    onChange={(e) => updateStage(sIdx, { markedBy: e.target.value as EvalMarkedBy })}
                    className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 cursor-pointer"
                  >
                    <option value="Guide">Guide</option>
                    <option value="HodOrCoordinator">HOD / Coordinator</option>
                    <option value="Any">Guide / Coord / HOD</option>
                  </select>
                </div>

                <div className="lg:col-span-2 flex items-center justify-end gap-1 pb-0.5">
                  <span className="font-mono text-xs font-semibold text-slate-700 mr-1.5">{stageSum(st)}m</span>
                  <button
                    type="button"
                    disabled={sIdx === 0}
                    onClick={() => moveStage(sIdx, -1)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={sIdx === draft.stages.length - 1}
                    onClick={() => moveStage(sIdx, 1)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteStage(sIdx)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    title="Delete stage"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {dateInvalid && (
                <div className="px-5 py-2 bg-red-50 border-b border-red-100 text-xs text-red-600">
                  Start date must be on or before end date.
                </div>
              )}

              {/* Optional Short Instructions */}
              <div className="px-5 py-2.5 border-b border-slate-100 flex items-center gap-3">
                <label className="text-[11px] font-medium text-slate-500 shrink-0">Instructions</label>
                <Input
                  value={st.instructions ?? ""}
                  onChange={(e) => updateStage(sIdx, { instructions: e.target.value })}
                  placeholder="Optional guidelines shown to students"
                  className="h-8 text-xs bg-white flex-1"
                />
              </div>

              {/* Split Body: Left = Marking Items (7 cols), Right = Documents (5 cols) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                {/* Marking Items */}
                <div className="lg:col-span-7 p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Marking Items</span>
                    <button
                      type="button"
                      onClick={() => addItem(sIdx)}
                      className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                    >
                      + Add item
                    </button>
                  </div>

                  <div className="space-y-2">
                    {st.items.map((it, j) => (
                      <div key={it.id || `item-${j}`} className="flex items-center gap-2">
                        <Input
                          value={it.title}
                          onChange={(e) => updateItem(sIdx, j, { title: e.target.value })}
                          placeholder="Parameter name"
                          className={`h-8 text-xs bg-white flex-1 min-w-0 ${!it.title.trim() ? "border-red-400" : ""}`}
                        />
                        <Input
                          type="number"
                          min={0}
                          value={it.maxMarks}
                          onChange={(e) => updateItem(sIdx, j, { maxMarks: Number(e.target.value) })}
                          className={`h-8 w-16 text-xs font-mono text-center bg-white shrink-0 ${(Number(it.maxMarks) || 0) <= 0 ? "border-red-400" : ""}`}
                        />
                        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 shrink-0">
                          {(["Team", "Individual"] as EvalScope[]).map((sc) => (
                            <button
                              key={sc}
                              type="button"
                              onClick={() => updateItem(sIdx, j, { scope: sc })}
                              className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                                it.scope === sc ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                              }`}
                            >
                              {sc === "Individual" ? "Ind." : "Team"}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteItem(sIdx, j)}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Documents / Submissions */}
                <div className="lg:col-span-5 p-5 space-y-2.5 bg-slate-50/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Documents</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => addSubmissionSlot(sIdx, "File")}
                        className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                      >
                        + File
                      </button>
                      <button
                        type="button"
                        onClick={() => addSubmissionSlot(sIdx, "Url")}
                        className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
                      >
                        + URL
                      </button>
                    </div>
                  </div>

                  {slots.length === 0 ? (
                    <p className="text-xs text-slate-400 py-1">No uploads required.</p>
                  ) : (
                    <div className="space-y-2">
                      {slots.map((sl, k) => (
                        <div key={sl.id || `slot-${k}`} className="flex items-center gap-2">
                          <Input
                            value={sl.label}
                            onChange={(e) => updateSubmissionSlot(sIdx, k, { label: e.target.value })}
                            placeholder={sl.slotType === "Url" ? "GitHub URL" : "Report / PPT"}
                            className={`h-8 text-xs bg-white flex-1 min-w-0 ${!sl.label.trim() ? "border-red-400" : ""}`}
                          />
                          <select
                            aria-label="Type"
                            value={sl.slotType}
                            onChange={(e) =>
                              updateSubmissionSlot(sIdx, k, { slotType: e.target.value as EvalSubmissionType })
                            }
                            className="h-8 px-2 text-xs rounded-lg border border-slate-200 bg-white shrink-0"
                          >
                            <option value="File">File</option>
                            <option value="Url">URL</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => deleteSubmissionSlot(sIdx, k)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={addStage}
          className="w-full py-3 rounded-xl border border-dashed border-slate-300 hover:border-emerald-600 bg-white text-xs font-semibold text-slate-600 hover:text-emerald-700 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Add stage
        </button>
      </div>
    </div>
  );
};
