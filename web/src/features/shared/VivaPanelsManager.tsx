"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Clock, MapPin } from "lucide-react";
import { Button } from "@/design-system/components/Button";
import { Card, CardHeader, CardTitle, CardContent } from "@/design-system/components/Card";
import { Input } from "@/design-system/components/Input";
import { Modal } from "@/design-system/components/Modal";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import { coordinatorApi, getUserProfile } from "@/lib/api";
import { ProjectProposalDto, VivaPanelDto } from "@/lib/api/types";
import { showToast } from "@/lib/toast";

interface DepartmentFacultyItem {
  id: string;
  fullName: string;
  designation?: string;
}

interface VivaPanelsManagerProps {
  trackId?: string;
}

export const VivaPanelsManager: React.FC<VivaPanelsManagerProps> = ({ trackId }) => {
  const queryClient = useQueryClient();
  const [isNewPanelModalOpen, setIsNewPanelModalOpen] = useState(false);
  const [newPanelName, setNewPanelName] = useState("");
  const [newPanelVenue, setNewPanelVenue] = useState("");
  const [newPanelDate, setNewPanelDate] = useState("");
  const [selectedEvaluators, setSelectedEvaluators] = useState<string[]>([""]);
  const [newSelectedTeamId, setNewSelectedTeamId] = useState("");
  const [schedulingPanel, setSchedulingPanel] = useState(false);

  const panelsQuery = useQuery({
    queryKey: ["shared", "viva-panels", trackId || "all"],
    queryFn: async () => {
      const [panelsRes, teamsRes, facRes] = await Promise.all([
        coordinatorApi.getPanels().catch(() => [] as VivaPanelDto[]),
        coordinatorApi.getTeams(undefined, trackId || undefined).catch(() => [] as ProjectProposalDto[]),
        coordinatorApi.getFaculty().catch(() => [] as DepartmentFacultyItem[]),
      ]);
      return {
        panels: panelsRes || [],
        teams: teamsRes || [],
        faculty: facRes || [],
      };
    },
  });

  const panels = panelsQuery.data?.panels ?? [];
  const teams = panelsQuery.data?.teams ?? [];
  const faculty = panelsQuery.data?.faculty ?? [];
  const loading = panelsQuery.isLoading;

  const loadData = async () => {
    await queryClient.invalidateQueries({ queryKey: ["shared", "viva-panels", trackId || "all"] });
  };

  const handleSchedulePanel = async (e: React.FormEvent) => {
    e.preventDefault();
    const validEvaluators = selectedEvaluators.filter(Boolean);
    if (!newPanelName.trim() || validEvaluators.length === 0) {
      showToast("Panel name and at least one evaluator are required.", "warning");
      return;
    }
    setSchedulingPanel(true);
    try {
      const profile = getUserProfile();
      await coordinatorApi.schedulePanel({
        departmentId: profile?.departmentId || "",
        academicTrackId: trackId || "00000000-0000-0000-0000-000000000000",
        panelName: newPanelName.trim(),
        roomOrLink: newPanelVenue.trim() || "TBD",
        scheduledAtUtc: newPanelDate ? new Date(newPanelDate).toISOString() : new Date().toISOString(),
        evaluatorUserIds: validEvaluators,
      });
      showToast("Viva panel scheduled successfully.", "success");
      setIsNewPanelModalOpen(false);
      setNewPanelName("");
      setNewPanelVenue("");
      setNewPanelDate("");
      setSelectedEvaluators([""]);
      setNewSelectedTeamId("");
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not schedule viva panel.", "error");
    } finally {
      setSchedulingPanel(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base">Viva Review Panels</CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Schedule defense panels, assign faculty evaluators, and link project teams.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsNewPanelModalOpen(true)}
          >
            Schedule Panel
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <div className="py-6 text-center text-xs text-slate-500">Loading Viva Panels...</div>
          ) : panels.length === 0 ? (
            <EmptyState
              title="No Viva Panels Scheduled"
              description="Schedule a panel to assign evaluators and a venue."
            />
          ) : (
            panels.map((p) => (
              <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold bg-brand-primary text-white px-2 py-0.5 rounded">
                      {p.panelName}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {p.roomOrLink || "TBD"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {p.scheduledAtUtc ? new Date(p.scheduledAtUtc).toLocaleString() : "TBD"}
                    </span>
                  </div>
                </div>
                <div className="text-slate-600">
                  <strong>Evaluators:</strong>{" "}
                  {p.evaluatorNames?.length ? p.evaluatorNames.join(", ") : "None assigned"}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Schedule Viva Panel Modal */}
      <Modal
        isOpen={isNewPanelModalOpen}
        onClose={() => setIsNewPanelModalOpen(false)}
        title="Schedule Viva Panel"
      >
        <form onSubmit={handleSchedulePanel} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Panel Name *</label>
            <Input
              required
              value={newPanelName}
              onChange={(e) => setNewPanelName(e.target.value)}
              placeholder="e.g., Panel A — AI & Systems"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Venue / Meeting Link</label>
              <Input
                value={newPanelVenue}
                onChange={(e) => setNewPanelVenue(e.target.value)}
                placeholder="e.g., Lab 302 or Meet URL"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Date &amp; Time</label>
              <input
                type="datetime-local"
                value={newPanelDate}
                onChange={(e) => setNewPanelDate(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Evaluators *</label>
              <button
                type="button"
                onClick={() => setSelectedEvaluators([...selectedEvaluators, ""])}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                + Add Evaluator
              </button>
            </div>
            {selectedEvaluators.map((evId, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={evId}
                  onChange={(e) => {
                    const next = [...selectedEvaluators];
                    next[idx] = e.target.value;
                    setSelectedEvaluators(next);
                  }}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                >
                  <option value="">Select faculty evaluator...</option>
                  {faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.fullName}{f.designation ? ` (${f.designation})` : ""}
                    </option>
                  ))}
                </select>
                {selectedEvaluators.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedEvaluators(selectedEvaluators.filter((_, i) => i !== idx))}
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Assign Team (Optional)</label>
            <select
              value={newSelectedTeamId}
              onChange={(e) => setNewSelectedTeamId(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
            >
              <option value="">Select a team...</option>
              {teams.map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.teamName ? `${t.teamName} (${t.teamCode})` : t.teamCode} — {t.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setIsNewPanelModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={schedulingPanel}>
              Schedule Panel
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};
