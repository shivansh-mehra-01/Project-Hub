"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus, Users, X } from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import { StudioBadge, StudioButton } from "./StudioPrimitives";

interface StartTeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialIdeaId?: string;
  initialTrackId?: string;
  onCreated?: () => void;
}

export function StartTeamModal({
  isOpen,
  onClose,
  initialIdeaId,
  initialTrackId,
  onCreated,
}: StartTeamModalProps) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const [selectedBankIdeaId, setSelectedBankIdeaId] = useState(initialIdeaId || "");
  const [projectTitle, setProjectTitle] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamAbstract, setTeamAbstract] = useState("");
  const [teamDomain, setTeamDomain] = useState("");
  const [teamTrackId, setTeamTrackId] = useState(initialTrackId || "");
  const [creatorRole, setCreatorRole] = useState("");
  const [yourSkillsInput, setYourSkillsInput] = useState("");

  const [requiredRoles, setRequiredRoles] = useState<string[]>([]);
  const [roleDraft, setRoleDraft] = useState("");
  const [requiredSkills, setRequiredSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState("");

  const [teamNote, setTeamNote] = useState("");
  const [publishImmediately, setPublishImmediately] = useState(true);

  useEffect(() => {
    if (isOpen) {
      if (initialIdeaId) setSelectedBankIdeaId(initialIdeaId);
      if (initialTrackId) setTeamTrackId(initialTrackId);
    }
  }, [isOpen, initialIdeaId, initialTrackId]);

  const tracksQuery = useQuery({
    queryKey: ["student", "tracks"],
    queryFn: () => studentApi.getAvailableTracks(),
    enabled: isOpen,
  });

  const ideasQuery = useQuery({
    queryKey: ["student", "project-ideas", teamTrackId],
    queryFn: () => studentApi.getProjectIdeas(teamTrackId || undefined),
    enabled: isOpen,
  });

  const tracks = tracksQuery.data || [];

  const bankIdeas = useMemo(() => {
    const data = ideasQuery.data;
    if (!data) return [];
    const ownApproved = (data.myIdeas || []).filter((i) => i.status === "Approved" && !i.claimedByTeamId);
    const seen = new Set(ownApproved.map((i) => i.id));
    return [...ownApproved, ...(data.existingIdeas || []).filter((i) => !seen.has(i.id))];
  }, [ideasQuery.data]);

  const selectedBankIdea = useMemo(
    () => bankIdeas.find((i) => i.id === selectedBankIdeaId) || null,
    [bankIdeas, selectedBankIdeaId]
  );

  useEffect(() => {
    if (selectedBankIdea) {
      setProjectTitle(selectedBankIdea.title);
    }
  }, [selectedBankIdea]);

  const parseCsvList = (raw: string) =>
    Array.from(
      new Set(
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

  const addTags = (
    raw: string,
    existing: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    clearDraft: () => void
  ) => {
    const items = parseCsvList(raw);
    if (items.length === 0) return;
    setList(Array.from(new Set([...existing, ...items])));
    clearDraft();
  };

  const submitCreateTeam = async (publishNow: boolean) => {
    if (teamName.trim().length < 2) {
      showToast("Team Name is required.", "warning");
      return;
    }
    if (!selectedBankIdeaId) {
      showToast("Please select a project or choose custom project.", "warning");
      return;
    }
    const finalTitle = projectTitle.trim() || selectedBankIdea?.title || "";
    if (finalTitle.length < 3) {
      showToast("Project Title is required.", "warning");
      return;
    }
    if (creatorRole.trim().length < 2) {
      showToast("Your Role is required.", "warning");
      return;
    }
    const cleanYourSkills = parseCsvList(yourSkillsInput);
    if (cleanYourSkills.length === 0) {
      showToast("Please enter at least one skill.", "warning");
      return;
    }
    if (!selectedBankIdea && teamAbstract.trim().length < 20) {
      showToast("Project description (min 20 chars) is required.", "warning");
      return;
    }

    setBusy(true);
    try {
      const baseAbstract = selectedBankIdea
        ? selectedBankIdea.abstract ||
          `${selectedBankIdea.problemStatement || ""}\n${selectedBankIdea.proposedSolution || ""}`.trim()
        : teamAbstract.trim();
      const finalAbstract =
        selectedBankIdea && teamNote.trim()
          ? `${baseAbstract}\n\nTeam Note: ${teamNote.trim()}`
          : baseAbstract;

      const allRoles = Array.from(new Set([...requiredRoles, ...parseCsvList(roleDraft)]));
      const allSkills = Array.from(new Set([...requiredSkills, ...parseCsvList(skillDraft)]));
      const combinedLookingFor = Array.from(new Set([...allRoles, ...allSkills]));

      await studentApi.createTeam({
        academicTrackId: teamTrackId || tracks[0]?.id || undefined,
        projectIdeaId: selectedBankIdea?.id,
        teamName: teamName.trim(),
        title: finalTitle,
        abstract: finalAbstract,
        domainTag: selectedBankIdea ? selectedBankIdea.domainTag : teamDomain.trim() || undefined,
        sdgCode: selectedBankIdea ? selectedBankIdea.sdgCode : undefined,
        creatorRole: creatorRole.trim(),
        requiredSkillsCsv:
          publishNow && combinedLookingFor.length > 0 ? combinedLookingFor.join(",") : undefined,
        publishImmediately: publishNow,
      });
      studentApi.updateProfile({ skills: cleanYourSkills }).catch(() => {});
      showToast(
        publishNow
          ? "Team published! Opening your workspace..."
          : "Draft team saved! Opening your workspace...",
        "success"
      );
      await queryClient.invalidateQueries({ queryKey: ["student"] });
      onCreated?.();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create team.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCreateTeam(publishImmediately);
  };

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleCreateTeam}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)
          ) {
            e.preventDefault();
          }
        }}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
              <Users className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-base font-semibold text-[#0F172A]">Start a Team</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {/* Team Name & Track */}
          <div className={tracks.length > 1 ? "grid gap-3.5 sm:grid-cols-2" : ""}>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Team Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g., CodeCrafters"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>
            {tracks.length > 1 && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Academic Track
                </label>
                <select
                  value={teamTrackId}
                  onChange={(e) => setTeamTrackId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                >
                  <option value="">Default Active Track</option>
                  {tracks.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Project Selection & Project Title */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Project <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={selectedBankIdeaId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedBankIdeaId(val);
                  if (val === "__custom__") {
                    setProjectTitle("");
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
              >
                <option value="">Select a project...</option>
                {bankIdeas.length > 0 && (
                  <optgroup label="Department Project Bank & Approved Ideas">
                    {bankIdeas.map((idea) => (
                      <option key={idea.id} value={idea.id}>
                        {idea.title} ({idea.domainTag})
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__custom__">+ Enter Custom Project</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Project Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="e.g., Smart Campus Grid"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>
          </div>

          {selectedBankIdea && (
            <div className="space-y-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StudioBadge tone="emerald">{selectedBankIdea.domainTag}</StudioBadge>
                {selectedBankIdea.sdgCode && (
                  <StudioBadge tone="sky">{selectedBankIdea.sdgCode}</StudioBadge>
                )}
              </div>
              <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                {selectedBankIdea.problemStatement || selectedBankIdea.abstract}
              </p>
            </div>
          )}

          {selectedBankIdeaId === "__custom__" && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Domain
                </label>
                <input
                  type="text"
                  value={teamDomain}
                  onChange={(e) => setTeamDomain(e.target.value)}
                  placeholder="e.g., AI/ML, IoT, FinTech"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={teamAbstract}
                  onChange={(e) => setTeamAbstract(e.target.value)}
                  placeholder="Briefly describe the problem and solution (min 20 chars)..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                />
              </div>
            </div>
          )}

          {/* Your Role & Skills */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Your Role <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={creatorRole}
                onChange={(e) => setCreatorRole(e.target.value)}
                placeholder="e.g., Backend Developer"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Your Skills <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={yourSkillsInput}
                onChange={(e) => setYourSkillsInput(e.target.value)}
                placeholder="e.g., React, Python, SQL"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>
          </div>

          {selectedBankIdea && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Team Note <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={teamNote}
                onChange={(e) => setTeamNote(e.target.value)}
                placeholder="Tech stack or expectations for teammates..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>
          )}

          {/* Team Visibility (Simple Radio Group) */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-700">Team Visibility</span>
              <div className="flex flex-wrap items-center gap-5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="radio"
                    name="teamVisibility"
                    checked={publishImmediately}
                    onChange={() => setPublishImmediately(true)}
                    className="h-4 w-4 accent-[#047857]"
                  />
                  Open for Joining
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="radio"
                    name="teamVisibility"
                    checked={!publishImmediately}
                    onChange={() => setPublishImmediately(false)}
                    className="h-4 w-4 accent-[#047857]"
                  />
                  Private (Invite Only)
                </label>
              </div>
            </div>

            {publishImmediately && (
              <div className="grid gap-3.5 sm:grid-cols-2">
                {/* Required Roles */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Required Roles <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={roleDraft}
                      onChange={(e) => setRoleDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addTags(roleDraft, requiredRoles, setRequiredRoles, () => setRoleDraft(""));
                        }
                      }}
                      placeholder="e.g., UI/UX Designer"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addTags(roleDraft, requiredRoles, setRequiredRoles, () => setRoleDraft(""))
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                  {requiredRoles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {requiredRoles.map((role) => (
                        <span
                          key={role}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-[#047857] border border-emerald-200/70"
                        >
                          {role}
                          <button
                            type="button"
                            onClick={() =>
                              setRequiredRoles(requiredRoles.filter((r) => r !== role))
                            }
                            aria-label={`Remove ${role}`}
                            className="hover:text-rose-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Required Skills */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Required Skills <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={skillDraft}
                      onChange={(e) => setSkillDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addTags(skillDraft, requiredSkills, setRequiredSkills, () => setSkillDraft(""));
                        }
                      }}
                      placeholder="e.g., Python, ML"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addTags(skillDraft, requiredSkills, setRequiredSkills, () => setSkillDraft(""))
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                  {requiredSkills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {requiredSkills.map((sk) => (
                        <span
                          key={sk}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 border border-slate-200"
                        >
                          {sk}
                          <button
                            type="button"
                            onClick={() =>
                              setRequiredSkills(requiredSkills.filter((s) => s !== sk))
                            }
                            aria-label={`Remove ${sk}`}
                            className="hover:text-rose-600"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-[#F8FAFC] px-6 py-3.5">
          <StudioButton type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </StudioButton>
          <div className="flex items-center gap-2">
            <StudioButton
              type="button"
              variant={publishImmediately ? "secondary" : "primary"}
              size="sm"
              loading={busy}
              onClick={() => void submitCreateTeam(false)}
            >
              {publishImmediately ? "Save as Draft" : "Create Private Team"}
            </StudioButton>
            {publishImmediately && (
              <StudioButton type="submit" size="sm" loading={busy}>
                <CheckCircle2 className="h-4 w-4" /> Publish Team
              </StudioButton>
            )}
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
}
