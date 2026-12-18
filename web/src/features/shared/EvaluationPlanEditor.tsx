"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  History,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
} from "lucide-react";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { TeamPhaseReviewPanel } from "@/features/faculty/components/TeamPhaseReviewPanel";
import { useTeamFormationRealtime } from "@/lib/realtime/useTeamFormationRealtime";
import {
  evaluationWorkflowApi,
  type EvaluationAnalyticsOverviewDto,
  type EvaluationAuditLogDto,
  type EvaluationPlanDetailDto,
  type EvaluationRequirementDto,
  type EvaluationStageConfigDto,
  type FlexibleRequirementGroupDto,
  type PlanAmendmentImpactDto,
  type PlanValidationResultDto,
  type StageDependencyDto,
  type TeamEvaluationJourneyDto,
} from "@/lib/api/evaluationWorkflowApi";
import { dynamicEvalApi } from "@/lib/api/dynamicEvalApi";
import { showToast } from "@/lib/toast";

interface EvaluationPlanEditorProps {
  trackId: string;
  trackName?: string;
  onSaved?: (plan: unknown) => void;
}

type EvalLocalTab = "plan" | "submissions" | "marks" | "overview";
type StageInnerTab = "requirements" | "settings";

const STAGE_TYPES = [
  { value: "Documentation", label: "Documentation" },
  { value: "Submission", label: "Submission" },
  { value: "Development", label: "Development & Testing" },
  { value: "ProgressReview", label: "Progress Review" },
  { value: "Presentation", label: "Presentation" },
  { value: "Demonstration", label: "Demonstration" },
  { value: "Viva", label: "Viva / Defense" },
  { value: "FinalEvaluation", label: "Final Evaluation" },
  { value: "Custom", label: "Custom Stage" },
];

const EVALUATION_METHODS = [
  { value: "FixedAfterApproval", label: "Auto on Approval" },
  { value: "ManualMarks", label: "Manual Marks" },
  { value: "UngradedApproval", label: "Approval Only (0m)" },
];

const toDateInput = (iso?: string | null) => (iso ? iso.slice(0, 10) : "");
const fromDateInput = (val: string) => (val ? `${val}T00:00:00Z` : null);

export const EvaluationPlanEditor: React.FC<EvaluationPlanEditorProps> = ({
  trackId,
  trackName,
  onSaved,
}) => {
  const [activeTab, setActiveTab] = useState<EvalLocalTab>("plan");
  const [stageInnerTab, setStageInnerTab] = useState<StageInnerTab>("requirements");
  const [expandedReqIdx, setExpandedReqIdx] = useState<number | null>(null);
  const [editingStageTitle, setEditingStageTitle] = useState(false);
  const [expandedGroupIdx, setExpandedGroupIdx] = useState<number | null>(null);

  const [plan, setPlan] = useState<EvaluationPlanDetailDto | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [declaredMaxMarks, setDeclaredMaxMarks] = useState(100);
  const [roundingPolicy, setRoundingPolicy] = useState("TwoDecimals");
  const [stages, setStages] = useState<EvaluationStageConfigDto[]>([]);
  const [dependencies, setDependencies] = useState<StageDependencyDto[]>([]);
  const [selectedStageIdx, setSelectedStageIdx] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [validation, setValidation] = useState<PlanValidationResultDto | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [amendmentModalOpen, setAmendmentModalOpen] = useState(false);
  const [amendmentImpact, setAmendmentImpact] = useState<PlanAmendmentImpactDto | null>(null);
  const [amendmentSummary, setAmendmentSummary] = useState("");

  // Analytics, Team Journey, Audit
  const [analytics, setAnalytics] = useState<EvaluationAnalyticsOverviewDto | null>(null);
  const [auditLogs, setAuditLogs] = useState<EvaluationAuditLogDto[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [selectedTeamJourney, setSelectedTeamJourney] = useState<TeamEvaluationJourneyDto | null>(null);
  const [teamJourneyCache, setTeamJourneyCache] = useState<Record<string, TeamEvaluationJourneyDto>>({});
  const [teamLoading, setTeamLoading] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [scheduleStageId, setScheduleStageId] = useState<string>("");
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("10:00 AM - 12:00 PM");
  const [scheduleVenue, setScheduleVenue] = useState("");

  const applyPlanState = useCallback((data: EvaluationPlanDetailDto) => {
    setPlan(data);
    setTitle(data.title);
    setDescription(data.description ?? "");
    setDeclaredMaxMarks(data.declaredMaxMarks);
    setRoundingPolicy(data.roundingPolicy || "TwoDecimals");
    setStages(data.activeVersion.stages || []);
    setDependencies(data.activeVersion.dependencies || []);
    setSelectedStageIdx(0);
    setExpandedReqIdx(null);
    setExpandedGroupIdx(null);
    setDirty(false);
    setValidation(null);
    if (data.activeVersion.stages?.length > 0 && data.activeVersion.stages[0].id) {
      setScheduleStageId(data.activeVersion.stages[0].id);
    }
  }, []);

  const loadPlan = useCallback(async () => {
    try {
      setLoading(true);
      const data = await evaluationWorkflowApi.getTrackPlan(trackId);
      applyPlanState(data);
    } catch {
      showToast("Failed to load evaluation plan.", "error");
    } finally {
      setLoading(false);
    }
  }, [trackId, applyPlanState]);

  const loadAnalyticsAndAudit = useCallback(async () => {
    try {
      const [an, logs] = await Promise.all([
        evaluationWorkflowApi.getTrackAnalytics(trackId),
        evaluationWorkflowApi.getAuditLogs(trackId),
      ]);
      setAnalytics(an);
      setAuditLogs(logs);
      if (an.matrix.length > 0) {
        setSelectedTeamId((prev) => prev || an.matrix[0].teamId);
      }
    } catch {
      // Non-blocking
    }
  }, [trackId]);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  useTeamFormationRealtime((evt) => {
    if (evt.eventType?.startsWith("Evaluation")) {
      void loadAnalyticsAndAudit();
    }
  });

  useEffect(() => {
    if (activeTab === "plan") return;
    if (!analytics) {
      void loadAnalyticsAndAudit();
    }
  }, [activeTab, analytics, loadAnalyticsAndAudit]);

  useEffect(() => {
    if (activeTab !== "submissions" || !selectedTeamId) return;
    let active = true;
    const cached = teamJourneyCache[selectedTeamId];
    if (cached) {
      setSelectedTeamJourney(cached);
    }
    (async () => {
      try {
        if (!cached) setTeamLoading(true);
        const j = await evaluationWorkflowApi.getTeamJourney(selectedTeamId);
        if (active) {
          setSelectedTeamJourney(j);
          setTeamJourneyCache((prev) => ({ ...prev, [selectedTeamId]: j }));
        }
      } catch {
        if (active && !cached) setSelectedTeamJourney(null);
      } finally {
        if (active) setTeamLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeTab, selectedTeamId]);

  const isDraft = plan?.activeVersion?.status === "Draft";
  const selectedStage = stages[selectedStageIdx] ?? null;

  const configuredTotalMarks = useMemo(
    () => stages.reduce((acc, s) => acc + (s.isGraded ? Number(s.maxMarks || 0) : 0), 0),
    [stages]
  );

  const stageConfiguredMarks = useMemo(() => {
    if (!selectedStage) return 0;
    const reqSum = selectedStage.requirements
      .filter((r) => !r.flexibleGroupId && (r.evaluationMethod === "FixedAfterApproval" || r.evaluationMethod === "ManualMarks"))
      .reduce((a, r) => a + Number(r.maxMarks || 0), 0);
    const rubSum = selectedStage.rubricCriteria.reduce((a, c) => a + Number(c.maxMarks || 0), 0);
    return reqSum + rubSum;
  }, [selectedStage]);

  const buildPayload = () => ({
    title,
    description,
    templateKey: plan?.templateKey || "engineering-default",
    declaredMaxMarks: Number(declaredMaxMarks || 100),
    roundingPolicy,
    stages: stages.map((s, idx) => ({
      ...s,
      orderIndex: idx + 1,
      flexibleGroups: [],
      requirements: s.requirements.filter((r) => !r.flexibleGroupId),
    })),
    dependencies,
  });

  const handleSaveDraft = async () => {
    try {
      setSaving(true);
      const updated = await evaluationWorkflowApi.saveDraftPlan(trackId, buildPayload());
      applyPlanState(updated);
      showToast("Draft saved.", "success");
      onSaved?.(updated);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not save draft.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleValidate = async () => {
    try {
      const res = await evaluationWorkflowApi.validatePlan(trackId, buildPayload());
      setValidation(res);
      if (res.isValid) {
        showToast("Plan is valid and ready to publish.", "success");
      } else {
        showToast(`${res.errors.length} issue(s) need attention.`, "error");
      }
    } catch {
      showToast("Validation failed.", "error");
    }
  };

  const handlePublish = async () => {
    try {
      setPublishing(true);
      if (dirty) {
        await evaluationWorkflowApi.saveDraftPlan(trackId, buildPayload());
      }
      const res = await evaluationWorkflowApi.validatePlan(trackId);
      setValidation(res);
      if (!res.isValid) {
        showToast(`Fix ${res.errors.length} issue(s) before publishing.`, "error");
        return;
      }
      const published = await evaluationWorkflowApi.publishPlan(trackId);
      applyPlanState(published);
      await loadAnalyticsAndAudit();
      showToast("Evaluation plan published.", "success");
      onSaved?.(published);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not publish plan.", "error");
    } finally {
      setPublishing(false);
    }
  };

  const handleOpenAmendmentModal = async () => {
    try {
      const impact = await evaluationWorkflowApi.getAmendmentImpact(trackId);
      setAmendmentImpact(impact);
      setAmendmentSummary("");
      setAmendmentModalOpen(true);
    } catch {
      showToast("Could not load amendment impact.", "error");
    }
  };

  const handleConfirmAmendment = async () => {
    if (!amendmentSummary.trim()) {
      showToast("Please describe the reason for this amendment.", "error");
      return;
    }
    try {
      const updated = await evaluationWorkflowApi.createAmendment(trackId, amendmentSummary.trim(), true);
      applyPlanState(updated);
      setAmendmentModalOpen(false);
      showToast("Amendment draft created.", "success");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not create amendment.", "error");
    }
  };

  const handleApplyTemplate = async (key: "engineering-default" | "blank") => {
    if (!isDraft) {
      showToast("Create an amendment draft first to switch templates.", "error");
      return;
    }
    try {
      setSaving(true);
      const updated = await evaluationWorkflowApi.applyTemplate(trackId, key);
      applyPlanState(updated);
      showToast("Template applied.", "success");
    } catch {
      showToast("Failed to apply template.", "error");
    } finally {
      setSaving(false);
    }
  };

  const updateStage = (idx: number, patch: Partial<EvaluationStageConfigDto>) => {
    setStages((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
    setDirty(true);
  };

  const handleAddStage = () => {
    if (!isDraft) return;
    const nextOrder = stages.length + 1;
    const newStage: EvaluationStageConfigDto = {
      orderIndex: nextOrder,
      title: `Stage ${nextOrder} — Custom Review`,
      description: "",
      instructions: "",
      stageType: "Custom",
      evaluatorType: "FacultyGuide",
      reviewerRole: "FacultyGuide",
      isGraded: true,
      maxMarks: 10,
      assessmentScope: "Team",
      lateSubmissionPolicy: "AllowNoPenalty",
      allowResubmission: true,
      allowReopening: true,
      exemptionPolicy: "EquivalentAlternative",
      multiEvaluatorPolicy: "Average",
      requirements: [
        {
          orderIndex: 1,
          title: "Stage Deliverable",
          requirementType: "Document",
          evaluationMethod: "FixedAfterApproval",
          maxMarks: 10,
          isMandatory: true,
          blocksNextStage: true,
          allowedFormats: "*",
          maxFileSizeBytes: 25 * 1024 * 1024,
          maxFileCount: 1,
          allowFileSubmission: true,
          allowUrlSubmission: false,
          allowTextSubmission: false,
          allowExistingDeliverableRef: false,
          reviewerRole: "FacultyGuide",
          evaluatorRole: "FacultyGuide",
          assessmentScope: "Team",
          allowResubmission: true,
          allowAlternativeSubmission: true,
          allowExemption: true,
        },
      ],
      flexibleGroups: [],
      rubricCriteria: [],
    };
    setStages((prev) => [...prev, newStage]);
    setSelectedStageIdx(stages.length);
    setExpandedReqIdx(null);
    setDirty(true);
  };

  const handleDuplicateStage = (idx: number) => {
    if (!isDraft) return;
    const src = stages[idx];
    const copy: EvaluationStageConfigDto = {
      ...JSON.parse(JSON.stringify(src)),
      id: undefined,
      orderIndex: stages.length + 1,
      title: `${src.title} (Copy)`,
    };
    setStages((prev) => [...prev, copy]);
    setSelectedStageIdx(stages.length);
    setDirty(true);
  };

  const handleMoveStage = (idx: number, dir: -1 | 1) => {
    if (!isDraft) return;
    const target = idx + dir;
    if (target < 0 || target >= stages.length) return;
    const next = [...stages];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setStages(next.map((s, i) => ({ ...s, orderIndex: i + 1 })));
    setSelectedStageIdx(target);
    setDirty(true);
  };

  const handleRemoveStage = (idx: number) => {
    if (!isDraft || stages.length <= 1) return;
    const next = stages.filter((_, i) => i !== idx).map((s, i) => ({ ...s, orderIndex: i + 1 }));
    setStages(next);
    setSelectedStageIdx(Math.max(0, idx - 1));
    setDirty(true);
  };

  const handleAddRequirement = (stageIdx: number) => {
    if (!isDraft) return;
    const st = stages[stageIdx];
    const req: EvaluationRequirementDto = {
      orderIndex: st.requirements.length + 1,
      title: "New Requirement",
      requirementType: "Document",
      evaluationMethod: "FixedAfterApproval",
      maxMarks: 0,
      isMandatory: true,
      blocksNextStage: true,
      allowedFormats: "pdf,docx",
      maxFileSizeBytes: 25 * 1024 * 1024,
      maxFileCount: 1,
      allowFileSubmission: true,
      allowUrlSubmission: false,
      allowTextSubmission: false,
      allowExistingDeliverableRef: false,
      reviewerRole: "FacultyGuide",
      evaluatorRole: "FacultyGuide",
      assessmentScope: "Team",
      allowResubmission: true,
      allowAlternativeSubmission: true,
      allowExemption: true,
    };
    const nextReqs = [...st.requirements, req];
    updateStage(stageIdx, { requirements: nextReqs });
    setExpandedReqIdx(nextReqs.length - 1);
  };

  const handleAddFlexibleGroup = (stageIdx: number) => {
    if (!isDraft) return;
    const st = stages[stageIdx];
    const grp: FlexibleRequirementGroupDto = {
      name: "Technical Design Artifacts",
      description: "Students select applicable technical artifacts for their project domain.",
      maxMarks: 4,
      minRequiredSelections: 4,
      maxAllowedSelections: 6,
      marksPerArtifact: 1,
      availableOptions: [
        "Data Flow Diagram (DFD)",
        "Entity Relationship Diagram (ERD)",
        "Use Case Diagram",
        "Sequence Diagram",
        "System Architecture",
        "ML Pipeline Diagram",
        "Circuit Diagram",
        "Threat Model",
      ],
      allowCustomArtifacts: true,
      allowAlternatives: true,
      allowExemptions: true,
      requireSelectionApproval: true,
      blocksNextStage: true,
      reviewerRole: "FacultyGuide",
      evaluationMethod: "FlexibleGroup",
    };
    const nextGroups = [...st.flexibleGroups, grp];
    updateStage(stageIdx, { flexibleGroups: nextGroups });
    setExpandedGroupIdx(nextGroups.length - 1);
  };

  const handlePublishTrackResults = async () => {
    try {
      await dynamicEvalApi.publishTrackResults(trackId);
      showToast("Final results published to students.", "success");
      await loadPlan();
      await loadAnalyticsAndAudit();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not publish results.", "error");
    }
  };

  const handleSaveSchedule = async () => {
    if (!scheduleStageId || !scheduleDate || !scheduleVenue.trim()) {
      showToast("Stage, date, and venue/link are required.", "error");
      return;
    }
    try {
      await evaluationWorkflowApi.upsertSchedule(trackId, {
        stageConfigId: scheduleStageId,
        projectTeamId: null,
        scheduledDateUtc: `${scheduleDate}T09:00:00Z`,
        timeSlot: scheduleTime,
        venueOrMeetingLink: scheduleVenue.trim(),
        assignedEvaluatorIds: [],
      });
      showToast("Presentation schedule saved.", "success");
      if (selectedTeamId) {
        const j = await evaluationWorkflowApi.getTeamJourney(selectedTeamId);
        setSelectedTeamJourney(j);
      }
    } catch {
      showToast("Could not save schedule.", "error");
    }
  };

  const handleReopenStage = async (teamId: string, stageId: string) => {
    if (!reopenReason.trim()) {
      showToast("Please enter a reason before reopening a stage.", "error");
      return;
    }
    try {
      await evaluationWorkflowApi.reopenStage(teamId, stageId, reopenReason.trim(), true);
      showToast("Stage reopened and downstream stages flagged for review.", "success");
      setReopenReason("");
      const j = await evaluationWorkflowApi.getTeamJourney(teamId);
      setSelectedTeamJourney(j);
      await loadAnalyticsAndAudit();
    } catch {
      showToast("Could not reopen stage.", "error");
    }
  };

  const currentStageDeps = dependencies.filter((d) => (d.stageOrderIndex ?? 0) === selectedStageIdx + 1);
  const dependsOnPrevious = currentStageDeps.some(
    (d) => d.dependencyType === "PreviousStageCompleted" && d.prerequisiteStageOrderIndex === selectedStageIdx
  );

  const toggleDependsOnPrevious = (enabled: boolean) => {
    if (!isDraft || selectedStageIdx === 0) return;
    setDependencies((prev) => {
      const filtered = prev.filter(
        (d) => !(d.stageOrderIndex === selectedStageIdx + 1 && d.dependencyType === "PreviousStageCompleted")
      );
      if (!enabled) return filtered;
      return [
        ...filtered,
        {
          stageOrderIndex: selectedStageIdx + 1,
          prerequisiteStageOrderIndex: selectedStageIdx,
          dependencyType: "PreviousStageCompleted",
          isBlocking: true,
          description: `Unlocks after Stage ${selectedStageIdx} is completed`,
        },
      ];
    });
    setDirty(true);
  };

  if (loading) {
    return (
      <div className="p-6 bg-white border border-slate-200 rounded-xl space-y-4 animate-pulse">
        <div className="h-7 w-1/3 bg-slate-200 rounded" />
        <div className="h-64 bg-slate-100 rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Clean Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900">
                {plan?.trackName || trackName || "Evaluation Management"}
              </h2>
              <Badge variant={isDraft ? "warning" : "success"}>
                {plan?.activeVersion?.status || "Draft"} v{plan?.activeVersion?.versionNumber || 1}
              </Badge>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  configuredTotalMarks === Number(declaredMaxMarks)
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {configuredTotalMarks === Number(declaredMaxMarks) && <CheckCircle2 className="w-3.5 h-3.5" />}
                {configuredTotalMarks} / {declaredMaxMarks} Marks
              </span>
              {plan?.resultsPublished && <Badge variant="info">Results Published</Badge>}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>{plan?.academicYear}</span>
              {plan?.semesterName && <span>• {plan.semesterName}</span>}
              <span>• {stages.length} Stages</span>
              {dirty && <span className="text-amber-600 font-medium">• Unsaved changes</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPreviewOpen(true)}>
              <Eye className="w-3.5 h-3.5 mr-1.5" />
              Preview
            </Button>
            {isDraft ? (
              <>
                <Button variant="secondary" size="sm" onClick={handleValidate}>
                  <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                  Validate
                </Button>
                <Button variant="secondary" size="sm" onClick={handleSaveDraft} disabled={saving}>
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  {saving ? "Saving..." : "Save Draft"}
                </Button>
                <Button variant="primary" size="sm" onClick={handlePublish} disabled={publishing}>
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  {publishing ? "Publishing..." : "Publish Plan"}
                </Button>
              </>
            ) : (
              <Button variant="secondary" size="sm" onClick={handleOpenAmendmentModal}>
                <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                Edit / Amend Plan
              </Button>
            )}
          </div>
        </div>

        {/* Sub-navigation + Template Switcher */}
        <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "plan", label: "Evaluation Plan" },
                { id: "submissions", label: "Submissions & Review" },
                { id: "marks", label: "Schedule & Results" },
                { id: "overview", label: "Progress Overview" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === t.id
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === "plan" && isDraft && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">Reset from template:</span>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value === "engineering-default" || e.target.value === "blank") {
                    void handleApplyTemplate(e.target.value);
                  }
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                <option value="" disabled>Choose template...</option>
                <option value="engineering-default">Engineering Default (5 Stages • 100 Marks)</option>
                <option value="blank">Blank Evaluation Plan</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Inline Validation Banner (only shown after clicking Validate or failed Publish) */}
      {validation && !validation.isValid && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {validation.errors.length} Validation Issue(s)
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validation.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => setValidation(null)}
            className="text-rose-600 hover:text-rose-800 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: Clean 2-Column Evaluation Plan Builder */}
      {activeTab === "plan" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Rail: Spacious Stage Timeline */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Stages ({stages.length})
              </span>
              {isDraft && (
                <button
                  type="button"
                  onClick={handleAddStage}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-2 py-1 rounded-md hover:bg-emerald-50"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Stage
                </button>
              )}
            </div>

            <div className="space-y-2">
              {stages.map((st, idx) => {
                const active = idx === selectedStageIdx;
                const hasDeps = dependencies.some((d) => (d.stageOrderIndex ?? 0) === idx + 1);
                const reqCount = st.requirements.filter((r) => !r.flexibleGroupId).length;
                const stageTypeLabel = st.stageType.replace(/([a-z])([A-Z])/g, "$1 $2");
                return (
                  <div
                    key={st.id || idx}
                    onClick={() => {
                      setSelectedStageIdx(idx);
                      setExpandedReqIdx(null);
                      setExpandedGroupIdx(null);
                      setEditingStageTitle(false);
                    }}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      active
                        ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          active ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-500 inline-flex items-center gap-1">
                            {stageTypeLabel}
                            {hasDeps && (
                              <span title="Locked until previous stage completes" className="text-amber-600">
                                <Lock className="w-3 h-3" />
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                            {st.isGraded ? `${st.maxMarks}m` : "0m"}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">
                          {st.title}
                        </div>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-[11px] text-slate-400">
                            {reqCount} {reqCount === 1 ? "requirement" : "requirements"}
                          </span>
                          {isDraft && active && (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleMoveStage(idx, -1); }}
                                disabled={idx === 0}
                                className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-30"
                                title="Move Up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleMoveStage(idx, 1); }}
                                disabled={idx === stages.length - 1}
                                className="p-1 rounded hover:bg-white text-slate-500 disabled:opacity-30"
                                title="Move Down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleDuplicateStage(idx); }}
                                className="p-1 rounded hover:bg-white text-slate-500"
                                title="Duplicate Stage"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleRemoveStage(idx); }}
                                disabled={stages.length <= 1}
                                className="p-1 rounded hover:bg-rose-50 text-rose-600 disabled:opacity-30"
                                title="Delete Stage"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Plan Total Marks Summary */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Plan Total Marks</span>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800">{configuredTotalMarks} /</span>
                <input
                  type="number"
                  disabled={!isDraft}
                  value={declaredMaxMarks}
                  onChange={(e) => {
                    setDeclaredMaxMarks(Number(e.target.value));
                    setDirty(true);
                  }}
                  className="w-16 rounded-md border border-slate-300 px-2 py-1 text-xs font-bold text-right"
                />
              </div>
            </div>
          </div>

          {/* Main Stage Workspace */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            {selectedStage ? (
              <>
                {/* Stage Header & Inner Tabs */}
                <div className="space-y-2 pb-4 border-b border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                      Stage {selectedStageIdx + 1} Configuration
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                          !selectedStage.isGraded || stageConfiguredMarks === Number(selectedStage.maxMarks)
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {selectedStage.isGraded
                          ? `${stageConfiguredMarks} / ${selectedStage.maxMarks} Marks Allocated`
                          : "Ungraded Stage"}
                      </span>
                      <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setStageInnerTab("requirements")}
                          className={`px-3 py-1 rounded-md transition-colors ${
                            stageInnerTab === "requirements" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                          }`}
                        >
                          Requirements
                        </button>
                        <button
                          type="button"
                          onClick={() => setStageInnerTab("settings")}
                          className={`px-3 py-1 rounded-md transition-colors ${
                            stageInnerTab === "settings" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                          }`}
                        >
                          Schedule & Rules
                        </button>
                      </div>
                    </div>
                  </div>

                  {isDraft && editingStageTitle ? (
                    <input
                      type="text"
                      autoFocus
                      value={selectedStage.title}
                      onChange={(e) => updateStage(selectedStageIdx, { title: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === "Escape") setEditingStageTitle(false);
                      }}
                      onBlur={() => setEditingStageTitle(false)}
                      className="w-full rounded-lg border border-emerald-500 bg-white px-2.5 py-1 text-base font-bold text-slate-900 focus:outline-none"
                    />
                  ) : (
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900 leading-tight">{selectedStage.title}</h3>
                      {isDraft && (
                        <button
                          type="button"
                          onClick={() => setEditingStageTitle(true)}
                          className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-slate-100 shrink-0"
                          title="Rename stage"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {stageInnerTab === "requirements" && (
                  <div className="space-y-5">
                    {/* Clean Requirements Table */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-slate-900">Submission Requirements</h4>
                        {isDraft && (
                          <Button variant="secondary" size="sm" onClick={() => handleAddRequirement(selectedStageIdx)}>
                            <Plus className="w-3.5 h-3.5 mr-1" /> Add Requirement
                          </Button>
                        )}
                      </div>

                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold">Requirement</th>
                              <th className="py-2.5 px-3 font-semibold w-40">Marking Method</th>
                              <th className="py-2.5 px-3 font-semibold w-20">Marks</th>
                              <th className="py-2.5 px-3 font-semibold">Rules</th>
                              <th className="py-2.5 px-3 font-semibold w-20 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedStage.requirements
                              .filter((r) => !r.flexibleGroupId)
                              .map((req, rIdx) => {
                                const isExpanded = expandedReqIdx === rIdx;
                                return (
                                  <React.Fragment key={req.id || rIdx}>
                                    <tr className="hover:bg-slate-50/70">
                                      <td className="py-2.5 px-3">
                                        <span className="font-semibold text-slate-900">{req.title}</span>
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <select
                                          disabled={!isDraft}
                                          value={req.evaluationMethod}
                                          onChange={(e) => {
                                            const method = e.target.value;
                                            const next = [...selectedStage.requirements];
                                            next[rIdx] = {
                                              ...req,
                                              evaluationMethod: method,
                                              maxMarks: method === "UngradedApproval" ? 0 : req.maxMarks,
                                            };
                                            updateStage(selectedStageIdx, { requirements: next });
                                          }}
                                          className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs bg-white"
                                        >
                                          {EVALUATION_METHODS.map((m) => (
                                            <option key={m.value} value={m.value}>{m.label}</option>
                                          ))}
                                        </select>
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <input
                                          type="number"
                                          disabled={!isDraft || req.evaluationMethod === "UngradedApproval"}
                                          value={req.maxMarks}
                                          onChange={(e) => {
                                            const next = [...selectedStage.requirements];
                                            next[rIdx] = { ...req, maxMarks: Number(e.target.value) };
                                            updateStage(selectedStageIdx, { requirements: next });
                                          }}
                                          className="w-14 rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-center disabled:bg-slate-100 disabled:text-slate-400"
                                        />
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <div className="flex flex-wrap gap-1">
                                          {req.allowFileSubmission && (
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                                              File
                                            </span>
                                          )}
                                          {req.allowUrlSubmission && (
                                            <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-medium">
                                              URL
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-2.5 px-3 text-right">
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => setExpandedReqIdx(isExpanded ? null : rIdx)}
                                            className={`p-1.5 rounded hover:bg-slate-200 ${
                                              isExpanded ? "bg-emerald-100 text-emerald-700" : "text-slate-500"
                                            }`}
                                            title="Edit requirement"
                                          >
                                            <Pencil className="w-3.5 h-3.5" />
                                          </button>
                                          {isDraft && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const next = selectedStage.requirements.filter((_, i) => i !== rIdx);
                                                updateStage(selectedStageIdx, { requirements: next });
                                                setExpandedReqIdx(null);
                                              }}
                                              className="p-1.5 rounded hover:bg-rose-50 text-rose-600"
                                              title="Remove requirement"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>

                                    {/* Unified Edit & Options Row */}
                                    {isExpanded && (
                                      <tr className="bg-slate-50/80">
                                        <td colSpan={5} className="px-4 py-3">
                                          <div className="flex flex-wrap items-end gap-3">
                                            <div className="flex-1 min-w-[220px]">
                                              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                                                Requirement Name
                                              </label>
                                              <input
                                                type="text"
                                                disabled={!isDraft}
                                                value={req.title}
                                                onChange={(e) => {
                                                  const next = [...selectedStage.requirements];
                                                  next[rIdx] = { ...req, title: e.target.value };
                                                  updateStage(selectedStageIdx, { requirements: next });
                                                }}
                                                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white focus:border-emerald-500 focus:outline-none"
                                              />
                                            </div>
                                            <div>
                                              <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                                                Submission Type
                                              </label>
                                              <select
                                                disabled={!isDraft}
                                                value={
                                                  req.allowFileSubmission && req.allowUrlSubmission
                                                    ? "both"
                                                    : req.allowUrlSubmission
                                                    ? "url"
                                                    : "file"
                                                }
                                                onChange={(e) => {
                                                  const v = e.target.value;
                                                  const next = [...selectedStage.requirements];
                                                  next[rIdx] = {
                                                    ...req,
                                                    allowFileSubmission: v === "file" || v === "both",
                                                    allowUrlSubmission: v === "url" || v === "both",
                                                    allowTextSubmission: false,
                                                  };
                                                  updateStage(selectedStageIdx, { requirements: next });
                                                }}
                                                className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-medium"
                                              >
                                                <option value="file">File Upload</option>
                                                <option value="url">Link / URL</option>
                                                <option value="both">File or URL</option>
                                              </select>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => setExpandedReqIdx(null)}
                                              className="px-3.5 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                                            >
                                              Done
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                  </React.Fragment>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {stageInnerTab === "settings" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-600">Stage Type</label>
                        <select
                          disabled={!isDraft}
                          value={selectedStage.stageType}
                          onChange={(e) => updateStage(selectedStageIdx, { stageType: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                        >
                          {STAGE_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-600">Max Marks</label>
                          <Input
                            type="number"
                            disabled={!isDraft || !selectedStage.isGraded}
                            value={selectedStage.maxMarks}
                            onChange={(e) => updateStage(selectedStageIdx, { maxMarks: Number(e.target.value) })}
                          />
                        </div>
                        <div className="flex items-end pb-2">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!isDraft}
                              checked={selectedStage.isGraded}
                              onChange={(e) =>
                                updateStage(selectedStageIdx, {
                                  isGraded: e.target.checked,
                                  maxMarks: e.target.checked ? selectedStage.maxMarks || 10 : 0,
                                })
                              }
                            />
                            Graded Stage
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-600">Start Date</label>
                        <Input
                          type="date"
                          disabled={!isDraft}
                          value={toDateInput(selectedStage.startDateUtc)}
                          onChange={(e) => updateStage(selectedStageIdx, { startDateUtc: fromDateInput(e.target.value) })}
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-600">Submission Deadline</label>
                        <Input
                          type="date"
                          disabled={!isDraft}
                          value={toDateInput(selectedStage.submissionDeadlineUtc)}
                          onChange={(e) => updateStage(selectedStageIdx, { submissionDeadlineUtc: fromDateInput(e.target.value) })}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-600">Evaluator</label>
                        <select
                          disabled={!isDraft}
                          value={selectedStage.evaluatorType}
                          onChange={(e) =>
                            updateStage(selectedStageIdx, {
                              evaluatorType: e.target.value as "FacultyGuide" | "VivaPanel",
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                        >
                          <option value="FacultyGuide">Assigned Faculty Guide</option>
                          <option value="VivaPanel">HOD / Coordinator / Evaluator Panel</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-xs font-semibold text-slate-600">Instructions for Students & Guides</label>
                        <textarea
                          rows={2}
                          disabled={!isDraft}
                          value={selectedStage.instructions || ""}
                          onChange={(e) => updateStage(selectedStageIdx, { instructions: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    {/* Unlock Dependency Rule */}
                    {selectedStageIdx > 0 && (
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <Lock className="w-4 h-4 text-amber-600" />
                            Stage Unlock Rule
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Require Stage {selectedStageIdx} ({stages[selectedStageIdx - 1]?.title}) to be completed before unlocking this stage.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!isDraft}
                          checked={dependsOnPrevious}
                          onChange={(e) => toggleDependsOnPrevious(e.target.checked)}
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </div>
                    )}
                  </div>
                )}

                {isDraft && (
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-500">
                      {dirty ? "You have unsaved changes." : "All changes saved to draft."}
                    </span>
                    <Button variant="primary" size="sm" onClick={handleSaveDraft} disabled={saving}>
                      <Save className="w-3.5 h-3.5 mr-1.5" />
                      {saving ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-slate-500">Select or add a stage to configure it.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Submissions & Review */}
      {activeTab === "submissions" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Teams — Submissions, Reviews &amp; Manual Marking</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any team below to review uploads, enter manual/rubric marks, and finalize evaluations.
              </p>
            </div>
            <Badge variant="neutral">{analytics?.matrix.length ?? 0} Teams</Badge>
          </div>

          {!analytics || analytics.matrix.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No participating teams or published evaluation plan yet.
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row gap-5 items-start">
              {/* Left: All Teams List */}
              <div className="w-full lg:w-80 shrink-0 space-y-2 max-h-[760px] overflow-y-auto pr-1">
                {analytics.matrix.map((m) => {
                  const isSelected = selectedTeamId === m.teamId;
                  return (
                    <button
                      key={m.teamId}
                      type="button"
                      onClick={() => setSelectedTeamId(m.teamId)}
                      className={`w-full text-left p-3.5 rounded-xl border transition outline-none ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-50/70 shadow-2xs ring-1 ring-emerald-200"
                          : "border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {m.teamName || m.teamCode}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {m.teamCode}
                            {m.guideName ? ` • ${m.guideName}` : ""}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            isSelected
                              ? "bg-[#047857] text-white"
                              : "bg-white text-slate-700 border border-slate-200"
                          }`}
                        >
                          {m.totalEarnedMarks} / {declaredMaxMarks}
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs text-slate-600 line-clamp-1">{m.projectTitle}</div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Selected Team Full Review & Manual Marking Panel */}
              <div className="flex-1 min-w-0 w-full rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-4">
                {selectedTeamId ? (
                  <TeamPhaseReviewPanel
                    key={selectedTeamId}
                    teamId={selectedTeamId}
                    reviewRoleMode="evaluator"
                    onUpdated={loadAnalyticsAndAudit}
                  />
                ) : (
                  <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
                    Tap a team on the left to start reviewing or entering manual marks.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Evaluations & Marks */}
      {activeTab === "marks" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Presentation Scheduling & Marks Publication</h3>
            <Button variant="primary" size="sm" onClick={handlePublishTrackResults}>
              <Send className="w-4 h-4 mr-1.5" />
              {plan?.resultsPublished ? "Results Published" : "Publish Results to Students"}
            </Button>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="text-xs font-semibold text-slate-600">Stage</label>
              <select
                value={scheduleStageId}
                onChange={(e) => setScheduleStageId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {stages.map((s) => (
                  <option key={s.id || s.orderIndex} value={s.id || ""}>
                    Stage {s.orderIndex}: {s.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Date</label>
              <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Time Slot</label>
              <Input value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="text-xs font-semibold text-slate-600">Venue / Link</label>
                <Input
                  placeholder="Room 304 / Meet URL"
                  value={scheduleVenue}
                  onChange={(e) => setScheduleVenue(e.target.value)}
                />
              </div>
              <Button variant="secondary" size="sm" onClick={handleSaveSchedule}>
                <Calendar className="w-4 h-4 mr-1" /> Save
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Progress Overview & Audit */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: "Teams", value: analytics?.totalParticipatingTeams ?? 0 },
              { label: "Awaiting Guide", value: analytics?.teamsAwaitingGuideApproval ?? 0 },
              { label: "Pending Submissions", value: analytics?.pendingSubmissionsCount ?? 0 },
              { label: "Overdue Stages", value: analytics?.overdueRequirementsCount ?? 0 },
              { label: "Completed Evals", value: analytics?.completedEvaluationsCount ?? 0 },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Team Progress Matrix</h3>
              <Button variant="secondary" size="sm" onClick={loadAnalyticsAndAudit}>
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold min-w-[230px]">Team &amp; Project</th>
                    {stages.map((st, sIdx) => (
                      <th key={st.id || sIdx} className="py-2.5 px-3 font-semibold text-center min-w-[115px]">
                        <div>Stage {sIdx + 1}</div>
                        <div className="text-[10px] font-normal text-slate-400 truncate max-w-[120px] mx-auto" title={st.title}>
                          {st.title}
                        </div>
                      </th>
                    ))}
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics?.matrix.map((row) => (
                    <tr key={row.teamId} className="hover:bg-slate-50">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 leading-snug">
                          {row.teamName || row.teamCode}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {row.teamCode} • {row.projectTitle}
                          {row.guideName ? ` • Guide: ${row.guideName}` : ""}
                        </div>
                      </td>
                      {row.stages.map((cell) => (
                        <td key={cell.stageConfigId} className="py-3 px-3 text-center">
                          <Badge
                            variant={
                              cell.status === "Completed" || cell.status === "Evaluated"
                                ? "success"
                                : cell.isUnlocked
                                ? "info"
                                : "neutral"
                            }
                          >
                            {cell.status}
                          </Badge>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {cell.finalMarks} / {cell.maxMarks}
                          </div>
                        </td>
                      ))}
                      <td className="py-3 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        {row.totalEarnedMarks} / {row.declaredMaxMarks}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-600" />
              Evaluation Audit History
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50 text-xs flex justify-between gap-3">
                  <div>
                    <span className="font-semibold text-slate-900">{log.actionType}</span>
                    <span className="text-slate-500 ml-2">
                      by {log.actingUserName || "User"} ({log.actingRole})
                    </span>
                    {log.reason && <div className="text-slate-600 mt-0.5">{log.reason}</div>}
                  </div>
                  <div className="text-slate-400 shrink-0">
                    {new Date(log.timestampUtc).toLocaleString()}
                  </div>
                </div>
              ))}
              {auditLogs.length === 0 && <p className="text-xs text-slate-400">No audit entries recorded yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* Student Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Student View Preview — {title}</h3>
              <Button variant="secondary" size="sm" onClick={() => setPreviewOpen(false)}>Close</Button>
            </div>
            <div className="space-y-3">
              {stages.map((st, idx) => (
                <div key={idx} className="p-3.5 rounded-lg border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">Stage {idx + 1}: {st.title}</span>
                    <Badge variant="info">{st.isGraded ? `${st.maxMarks} Marks` : "Ungraded"}</Badge>
                  </div>
                  <p className="text-xs text-slate-600">{st.instructions || st.description}</p>
                  <div className="text-xs text-slate-500">
                    {st.requirements.filter((r) => !r.flexibleGroupId).length} requirement(s) •{" "}
                    {st.flexibleGroups.length} flexible group(s) • {st.rubricCriteria.length} rubric criteria
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Amendment Impact Modal */}
      {amendmentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Create Controlled Plan Amendment</h3>
            {amendmentImpact && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div>Affected Teams: <strong>{amendmentImpact.affectedTeamsCount}</strong></div>
                <div>Existing Submissions Preserved: <strong>{amendmentImpact.existingSubmissionsCount}</strong></div>
                <div>Finalized Marks Preserved: <strong>{amendmentImpact.finalizedMarksCount}</strong></div>
              </div>
            )}
            <div>
              <label className="text-xs font-semibold text-slate-700">Amendment Reason / Change Summary</label>
              <Input
                value={amendmentSummary}
                onChange={(e) => setAmendmentSummary(e.target.value)}
                placeholder="e.g. Extended Stage 2 deadline by 3 days"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setAmendmentModalOpen(false)}>Cancel</Button>
              <Button variant="primary" size="sm" onClick={handleConfirmAmendment}>Create Draft Revision</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
