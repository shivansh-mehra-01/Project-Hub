"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Compass,
  Plus,
  Play,
  Pause,
  RotateCcw,
  Lock,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Users,
  User,
  Calendar,
  BookOpen,
  X,
  ArrowLeft,
} from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { PageErrorState } from "@/design-system/patterns/PageStates";
import { EvaluationPlanEditor } from "@/features/shared/EvaluationPlanEditor";
import {
  hodApi,
  CollegeTrackDto,
  HodAcademicContextDto,
  ParticipationMode,
  AcademicTrackStatus,
} from "@/lib/api";
import { HodProjectsTabBar } from "../components/HodProjectsTabBar";

const STATUS_BADGE: Record<AcademicTrackStatus, "success" | "warning" | "neutral" | "danger"> = {
  Open: "success",
  Draft: "neutral",
  Paused: "warning",
  Closed: "danger",
};

interface TrackFormState {
  name: string;
  description: string;
  academicYear: string;
  academicSessionId: string;
  semesterTermId: string;
  semesterNumber?: number;
  subjectOfferingId: string;
  participationMode: ParticipationMode;
  minTeamSize: number;
  maxTeamSize: number;
  allowCrossBranchTeams: boolean;
  allowInterdisciplinaryTeams: boolean;
  registrationOpensUtc: string;
  proposalDeadlineUtc: string;
  finalSubmissionDeadlineUtc: string;
  guideWeightPct: number;
  midTermWeightPct: number;
  finalVivaWeightPct: number;
  sharedProjectRubricPct: number;
  individualStudentRubricPct: number;
  coordinatorUserId: string;
  launchImmediately: boolean;
}

const DEFAULT_FORM: TrackFormState = {
  name: "",
  description: "",
  academicYear: "",
  academicSessionId: "",
  semesterTermId: "",
  semesterNumber: undefined,
  subjectOfferingId: "",
  participationMode: "Team",
  minTeamSize: 2,
  maxTeamSize: 4,
  allowCrossBranchTeams: false,
  allowInterdisciplinaryTeams: false,
  registrationOpensUtc: "",
  proposalDeadlineUtc: "",
  finalSubmissionDeadlineUtc: "",
  guideWeightPct: 30,
  midTermWeightPct: 30,
  finalVivaWeightPct: 40,
  sharedProjectRubricPct: 60,
  individualStudentRubricPct: 40,
  coordinatorUserId: "",
  launchImmediately: true,
};

export const HodTracksView: React.FC = () => {
  useDashboardHeader({
    title: "Department Project Tracks",
    breadcrumb: "HOD Console • Project Tracks",
  });

  const [tracks, setTracks] = useState<CollegeTrackDto[]>([]);
  const [context, setContext] = useState<HodAcademicContextDto | null>(null);
  const [facultyList, setFacultyList] = useState<Array<{ facultyId: string; fullName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [evalPlanTrack, setEvalPlanTrack] = useState<CollegeTrackDto | null>(null);
  const [editingTrack, setEditingTrack] = useState<CollegeTrackDto | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<TrackFormState>(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [tracksData, ctxData, facData] = await Promise.all([
        hodApi.getTracks(),
        hodApi.getAcademicContext().catch(() => null),
        hodApi.getFaculty().catch(() => []),
      ]);
      setTracks(tracksData);
      setContext(ctxData);
      setFacultyList(facData);
    } catch (err: any) {
      setError(err?.message || "Failed to load department project tracks.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateWizard = () => {
    const activeSession = context?.availableSessions?.find((s) => s.isActive) ?? context?.availableSessions?.[0];
    const firstSem = context?.availableSemesters?.[0];
    const validSemId = firstSem?.id && firstSem.id !== "00000000-0000-0000-0000-000000000000" ? firstSem.id : "";
    setEditingTrack(null);
    setWizardStep(1);
    setFormError(null);
    setForm({
      ...DEFAULT_FORM,
      academicYear: activeSession?.label || "",
      academicSessionId: activeSession?.id || "",
      semesterTermId: validSemId,
      semesterNumber: firstSem?.semesterNumber,
      subjectOfferingId: context?.availableOfferings?.[0]?.id || "",
      coordinatorUserId: "",
    });
    setModalOpen(true);
  };

  const toLocalDateInput = (iso?: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const openEditModal = (track: CollegeTrackDto) => {
    setEditingTrack(track);
    setWizardStep(1);
    setFormError(null);
    setForm({
      name: track.name,
      description: track.description || "",
      academicYear: track.academicYear,
      academicSessionId: track.academicSessionId || "",
      semesterTermId: track.semesterTermId || "",
      subjectOfferingId: track.subjectOfferingId || "",
      participationMode: track.participationMode || "Team",
      minTeamSize: track.minTeamSize ?? 2,
      maxTeamSize: track.maxTeamSize ?? 4,
      allowCrossBranchTeams: !!track.allowCrossBranchTeams,
      allowInterdisciplinaryTeams: !!track.allowInterdisciplinaryTeams,
      registrationOpensUtc: toLocalDateInput(track.registrationOpensUtc),
      proposalDeadlineUtc: toLocalDateInput(track.proposalDeadlineUtc),
      finalSubmissionDeadlineUtc: toLocalDateInput(track.finalSubmissionDeadlineUtc),
      guideWeightPct: track.guideWeightPct,
      midTermWeightPct: track.midTermWeightPct,
      finalVivaWeightPct: track.finalVivaWeightPct,
      sharedProjectRubricPct: track.sharedProjectRubricPct,
      individualStudentRubricPct: track.individualStudentRubricPct,
      coordinatorUserId: track.coordinatorUserId || "",
      launchImmediately: track.status === "Open",
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    const activeSemTrack = !editingTrack && form.semesterNumber
      ? tracks.find((t) => {
          const st = t.status ?? (t.isActive ? "Open" : "Closed");
          const sameYear = !form.academicYear || !t.academicYear || t.academicYear === form.academicYear;
          return st !== "Closed" && t.semesterNumber === form.semesterNumber && sameYear;
        })
      : undefined;
    if (activeSemTrack) {
      setFormError(`An active project ('${activeSemTrack.name}') already exists for Semester ${form.semesterNumber}. Close it before creating a new one.`);
      return;
    }
    if (!form.name.trim()) {
      setFormError("Track name is required.");
      return;
    }
    if (form.guideWeightPct + form.midTermWeightPct + form.finalVivaWeightPct !== 100) {
      setFormError("Evaluation weights (Guide + Mid-Term + Final Viva) must sum to 100%.");
      return;
    }
    if (form.sharedProjectRubricPct + form.individualStudentRubricPct !== 100) {
      setFormError("Rubric split (Shared + Individual) must sum to 100%.");
      return;
    }
    if (
      form.registrationOpensUtc &&
      form.proposalDeadlineUtc &&
      form.proposalDeadlineUtc <= form.registrationOpensUtc
    ) {
      setFormError("Registration deadline must be after the registration opens date.");
      return;
    }

    try {
      setSubmitting(true);
      const opensIso = form.registrationOpensUtc ? new Date(`${form.registrationOpensUtc}T00:00:00`).toISOString() : undefined;
      const proposalIso = form.proposalDeadlineUtc ? new Date(`${form.proposalDeadlineUtc}T23:59:59`).toISOString() : undefined;
      const finalIso = form.finalSubmissionDeadlineUtc ? new Date(`${form.finalSubmissionDeadlineUtc}T23:59:59`).toISOString() : undefined;

      if (editingTrack) {
        await hodApi.updateTrack(editingTrack.id, {
          name: form.name.trim(),
          description: form.description.trim(),
          participationMode: form.participationMode,
          minTeamSize: form.participationMode === "Individual" ? 1 : form.minTeamSize,
          maxTeamSize: form.participationMode === "Individual" ? 1 : form.maxTeamSize,
          allowCrossBranchTeams: form.allowCrossBranchTeams,
          allowInterdisciplinaryTeams: form.allowInterdisciplinaryTeams,
          registrationOpensUtc: opensIso,
          proposalDeadlineUtc: proposalIso,
          finalSubmissionDeadlineUtc: finalIso,
          guideWeightPct: form.guideWeightPct,
          midTermWeightPct: form.midTermWeightPct,
          finalVivaWeightPct: form.finalVivaWeightPct,
          sharedProjectRubricPct: form.sharedProjectRubricPct,
          individualStudentRubricPct: form.individualStudentRubricPct,
          coordinatorUserId: form.coordinatorUserId || "00000000-0000-0000-0000-000000000000",
        });
        showToast("Project track updated.");
      } else {
        const cleanSemId =
          form.semesterTermId && form.semesterTermId !== "00000000-0000-0000-0000-000000000000"
            ? form.semesterTermId
            : undefined;
        await hodApi.createTrack({
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          academicYear: form.academicYear.trim() || "2025-26",
          academicSessionId: form.academicSessionId || undefined,
          semesterTermId: cleanSemId,
          semesterNumber: form.semesterNumber,
          subjectOfferingId: form.subjectOfferingId || undefined,
          participationMode: form.participationMode,
          minTeamSize: form.participationMode === "Individual" ? 1 : form.minTeamSize,
          maxTeamSize: form.participationMode === "Individual" ? 1 : form.maxTeamSize,
          launchImmediately: form.launchImmediately,
          allowCrossBranchTeams: form.allowCrossBranchTeams,
          allowInterdisciplinaryTeams: form.allowInterdisciplinaryTeams,
          proposalDeadlineUtc: proposalIso,
          finalSubmissionDeadlineUtc: finalIso,
          guideWeightPct: form.guideWeightPct,
          midTermWeightPct: form.midTermWeightPct,
          finalVivaWeightPct: form.finalVivaWeightPct,
          sharedProjectRubricPct: form.sharedProjectRubricPct,
          individualStudentRubricPct: form.individualStudentRubricPct,
          coordinatorUserId: form.coordinatorUserId || "00000000-0000-0000-0000-000000000000",
        });
        showToast(form.launchImmediately ? "Project track initialized and launched." : "Project track saved as draft.");
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      setFormError(err?.message || "Failed to save project track.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLifecycleAction = async (
    trackId: string,
    action: "launch" | "pause" | "resume" | "close"
  ) => {
    try {
      if (action === "launch") await hodApi.launchTrack(trackId);
      if (action === "pause") await hodApi.pauseTrack(trackId);
      if (action === "resume") await hodApi.resumeTrack(trackId);
      if (action === "close") await hodApi.closeTrack(trackId);
      showToast(`Track ${action}ed successfully.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || `Failed to ${action} track.`);
    }
  };

  const openTracksCount = tracks.filter((t) => (t.status ?? (t.isActive ? "Open" : "Closed")) === "Open").length;

  if (evalPlanTrack) {
    return (
      <div className="space-y-6">
        <HodProjectsTabBar />
        {toast && (
          <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">{evalPlanTrack.name} — Evaluation Plan</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Define evaluation phases, criteria, marks, and evaluator roles for this project track.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => setEvalPlanTrack(null)}
            className="shrink-0"
          >
            Back to Tracks
          </Button>
        </div>

        <Card className="border-slate-200/90 bg-white">
          <CardContent className="p-5 sm:p-6">
            <EvaluationPlanEditor
              trackId={evalPlanTrack.id}
              trackName={evalPlanTrack.name}
              onSaved={() => {
                setEvalPlanTrack(null);
                showToast("Evaluation plan saved.");
              }}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (modalOpen && editingTrack) {
    return (
      <div className="space-y-6">
        <HodProjectsTabBar />
        {toast && (
          <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Edit Project Track</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Update settings, coordinator, team bounds, and deadlines for {editingTrack.name}.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => setModalOpen(false)}
            className="shrink-0"
          >
            Back to Tracks
          </Button>
        </div>

        {formError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <Card className="border-slate-200/90 bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-900">1. Project Details</CardTitle>
            <CardDescription className="text-xs">
              Configure the track name and assigned faculty coordinator. Academic year is locked to the session.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Track Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., Minor 1 — 5th Semester"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Year</label>
                <input
                  type="text"
                  value={form.academicYear}
                  disabled
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Project Coordinator</label>
              <select
                value={form.coordinatorUserId}
                onChange={(e) => setForm((p) => ({ ...p, coordinatorUserId: e.target.value }))}
                className="w-full sm:max-w-md rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Unassigned (Select faculty coordinator...)</option>
                {facultyList.map((f) => (
                  <option key={f.facultyId} value={f.facultyId}>
                    {f.fullName}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-900">2. Team Rules</CardTitle>
            <CardDescription className="text-xs">
              Configure allowed team size bounds for student registrations in this window.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {[
                {
                  id: "flexible",
                  label: "Flexible Range (Min – Max)",
                  active: form.minTeamSize !== form.maxTeamSize,
                  onClick: () => {
                    if (form.minTeamSize === form.maxTeamSize) {
                      setForm((p) => ({ ...p, minTeamSize: 2, maxTeamSize: 4 }));
                    }
                  },
                },
                {
                  id: "fixed",
                  label: "Fixed Team Size",
                  active: form.minTeamSize === form.maxTeamSize,
                  onClick: () => {
                    const val = form.maxTeamSize >= 2 ? form.maxTeamSize : 3;
                    setForm((p) => ({ ...p, minTeamSize: val, maxTeamSize: val }));
                  },
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={opt.onClick}
                  className={`px-3 py-1.5 rounded-lg font-medium border transition-colors cursor-pointer ${
                    opt.active
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {form.minTeamSize === form.maxTeamSize ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fixed Team Size *</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={form.maxTeamSize}
                    onChange={(e) => {
                      const val = Math.max(2, Math.min(10, Number(e.target.value) || 2));
                      setForm((p) => ({ ...p, minTeamSize: val, maxTeamSize: val }));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <p className="text-xs text-slate-500 pb-2">
                  Every team must have exactly <strong className="text-slate-800">{form.maxTeamSize}</strong> members.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Minimum Team Size *</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={form.minTeamSize}
                    onChange={(e) => setForm((p) => ({ ...p, minTeamSize: Math.max(2, Number(e.target.value) || 2) }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Maximum Team Size *</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={form.maxTeamSize}
                    onChange={(e) => setForm((p) => ({ ...p, maxTeamSize: Math.max(2, Number(e.target.value) || 4) }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-900">3. Registration Schedule</CardTitle>
            <CardDescription className="text-xs">
              Define when eligible students can begin registering teams and the final registration cutoff.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Registration Opens *</label>
              <input
                type="date"
                value={form.registrationOpensUtc}
                onChange={(e) => setForm((p) => ({ ...p, registrationOpensUtc: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  { label: "Today", days: 0 },
                  { label: "Tomorrow", days: 1 },
                  { label: "Next Monday", days: ((8 - new Date().getDay()) % 7) || 7 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() + preset.days);
                      const y = d.getFullYear();
                      const m = String(d.getMonth() + 1).padStart(2, "0");
                      const day = String(d.getDate()).padStart(2, "0");
                      setForm((p) => ({ ...p, registrationOpensUtc: `${y}-${m}-${day}` }));
                    }}
                    className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Registration Deadline *</label>
              <input
                type="date"
                value={form.proposalDeadlineUtc}
                min={form.registrationOpensUtc || undefined}
                onChange={(e) => setForm((p) => ({ ...p, proposalDeadlineUtc: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  { label: "+7 Days", days: 7 },
                  { label: "+14 Days", days: 14 },
                  { label: "+30 Days", days: 30 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      const base = form.registrationOpensUtc ? new Date(`${form.registrationOpensUtc}T00:00:00`) : new Date();
                      base.setDate(base.getDate() + preset.days);
                      const y = base.getFullYear();
                      const m = String(base.getMonth() + 1).padStart(2, "0");
                      const day = String(base.getDate()).padStart(2, "0");
                      setForm((p) => ({ ...p, proposalDeadlineUtc: `${y}-${m}-${day}` }));
                    }}
                    className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/90 bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-slate-900">4. Project Guidelines</CardTitle>
            <CardDescription className="text-xs">
              General academic rules and submission instructions displayed to students in this cycle.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Objectives, deliverables, and expectations for students..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
            />
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3 pb-4">
          <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" disabled={submitting} onClick={handleSave}>
            {submitting ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <HodProjectsTabBar />
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Initialize, launch, and govern project tracks for {context?.departmentName || "your department"}.
        </p>
        <Link href="/hod/projects/start-window" className="shrink-0">
          <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
            Start Project Window
          </Button>
        </Link>
      </div>

      <PageErrorState error={error} />

      {!loading && openTracksCount === 0 && tracks.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="p-4 flex items-start gap-3">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-700 shrink-0">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                No Open Project Track for Students
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                Students in your department cannot start new Minor or Major projects until at least one track is launched. Use <strong>Start Project Window</strong> above or launch an existing track.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <Card>
          <CardContent className="p-8 text-center text-xs text-slate-500">
            Loading department project tracks...
          </CardContent>
        </Card>
      ) : tracks.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <Compass className="h-8 w-8 text-slate-400 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              No Department Project Tracks Initialized
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create a track to define whether students participate individually or in teams, set proposal deadlines, and configure evaluation weights.
            </p>
            <Link href="/hod/projects/start-window">
              <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
                Start Project Window
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {tracks.map((track) => {
            const status: AcademicTrackStatus = track.status ?? (track.isActive ? "Open" : "Closed");
            const isIndividual = track.participationMode === "Individual";
            return (
              <Card key={track.id} className="border-slate-200/90 bg-white">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-base">{track.name}</CardTitle>
                        <Badge variant={STATUS_BADGE[status]}>{status}</Badge>
                      </div>
                      <CardDescription className="mt-1 text-xs">
                        {track.academicYear}
                        {track.semesterNumber ? ` • Sem ${track.semesterNumber}` : ""}
                        {track.subjectCode ? ` • ${track.subjectCode} (${track.subjectName})` : ""}
                      </CardDescription>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditModal(track)}
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {track.description && (
                    <p className="text-xs text-slate-600 line-clamp-2" title={track.description}>{track.description}</p>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-lg bg-slate-50 border border-slate-200/70 p-2.5">
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        {isIndividual ? <User className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                        Participation
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {isIndividual
                          ? "Individual (1)"
                          : `Team (${track.minTeamSize ?? 2}–${track.maxTeamSize ?? 4})`}
                      </div>
                    </div>

                    <div className="rounded-lg bg-slate-50 border border-slate-200/70 p-2.5">
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <BookOpen className="h-3 w-3" />
                        Projects
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {track.teamCount ?? 0} Registered
                      </div>
                    </div>

                    <div className="rounded-lg bg-slate-50 border border-slate-200/70 p-2.5">
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <User className="h-3 w-3" />
                        Coordinator
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5 truncate" title={track.coordinatorName || "Unassigned"}>
                        {track.coordinatorName || "Unassigned"}
                      </div>
                    </div>

                    <div className="rounded-lg bg-slate-50 border border-slate-200/70 p-2.5">
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Proposal Cutoff
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {track.proposalDeadlineUtc
                          ? new Date(track.proposalDeadlineUtc).toLocaleDateString()
                          : "No cutoff"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500">
                      Dynamic Evaluation Plan
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEvalPlanTrack(track)}
                      >
                        Evaluation Plan
                      </Button>
                      {status === "Draft" && (
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<Play className="h-3.5 w-3.5" />}
                          onClick={() => handleLifecycleAction(track.id, "launch")}
                        >
                          Launch
                        </Button>
                      )}
                      {status === "Open" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Pause className="h-3.5 w-3.5" />}
                          onClick={() => handleLifecycleAction(track.id, "pause")}
                        >
                          Pause
                        </Button>
                      )}
                      {status === "Paused" && (
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                          onClick={() => handleLifecycleAction(track.id, "resume")}
                        >
                          Resume
                        </Button>
                      )}
                      {status !== "Closed" && (
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Lock className="h-3.5 w-3.5" />}
                          onClick={() => handleLifecycleAction(track.id, "close")}
                        >
                          Close
                        </Button>
                      )}
                    </div>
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
