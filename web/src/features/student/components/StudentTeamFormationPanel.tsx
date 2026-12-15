"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  Edit3,
  Globe,
  Lightbulb,
  Lock,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { Textarea } from "@/design-system/components/Textarea";
import { Modal } from "@/design-system/components/Modal";
import { studentApi } from "@/lib/api/studentApi";
import {
  CollegeTrackDto,
  ProjectIdeaItemDto,
  PublishedTeamSummaryDto,
  TeamJoinRequestDto,
} from "@/lib/api/types";
import {
  PREDEFINED_DOMAINS,
  UN_SDG_GOALS,
  formatSdgLabel,
} from "@/features/shared/projectIdeaCatalog";

export interface StudentTeamFormationPanelProps {
  availableTracks: CollegeTrackDto[];
  tracksLoading: boolean;
  onTeamCreated: () => Promise<void> | void;
}

export const StudentTeamFormationPanel: React.FC<StudentTeamFormationPanelProps> = ({
  availableTracks,
  tracksLoading,
  onTeamCreated,
}) => {
  const [activeTab, setActiveTab] = useState<"ideas" | "join">("ideas");
  const [selectedTrackId, setSelectedTrackId] = useState<string>("");
  const [profileSkills, setProfileSkills] = useState<string[]>([]);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [guidelinesTrack, setGuidelinesTrack] = useState<CollegeTrackDto | null>(null);

  // Ideas state (Idea-First)
  const [existingIdeas, setExistingIdeas] = useState<ProjectIdeaItemDto[]>([]);
  const [myIdeas, setMyIdeas] = useState<ProjectIdeaItemDto[]>([]);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [ideaSearch, setIdeaSearch] = useState("");
  const [ideaDomainFilter, setIdeaDomainFilter] = useState("ALL");

  // Submit / Edit Own Idea modal
  const [ideaModalOpen, setIdeaModalOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<ProjectIdeaItemDto | null>(null);
  const [ideaTitle, setIdeaTitle] = useState("");
  const [ideaDomain, setIdeaDomain] = useState<string>(PREDEFINED_DOMAINS[0]);
  const [ideaSdg, setIdeaSdg] = useState<string>("SDG-9");
  const [ideaProblem, setIdeaProblem] = useState("");
  const [ideaSolution, setIdeaSolution] = useState("");
  const [submittingIdea, setSubmittingIdea] = useState(false);
  const [ideaError, setIdeaError] = useState<string | null>(null);

  // Create Team modal (from selected Idea OR custom idea)
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<ProjectIdeaItemDto | null>(null);
  const [teamName, setTeamName] = useState("");
  const [creatorRole, setCreatorRole] = useState("");
  const [yourSkills, setYourSkills] = useState<string[]>([""]);
  const [requiredRoles, setRequiredRoles] = useState<string[]>([""]);
  const [requiredSkills, setRequiredSkills] = useState<string[]>([""]);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [teamNote, setTeamNote] = useState("");
  // Fallback custom idea fields when creating without a pre-approved idea
  const [customTitle, setCustomTitle] = useState("");
  const [customDomain, setCustomDomain] = useState<string>(PREDEFINED_DOMAINS[0]);
  const [customSdg, setCustomSdg] = useState<string>("SDG-9");
  const [customAbstract, setCustomAbstract] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Explore Teams & Join Requests
  const [publishedTeams, setPublishedTeams] = useState<PublishedTeamSummaryDto[]>([]);
  const [myRequests, setMyRequests] = useState<TeamJoinRequestDto[]>([]);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [skillFilter, setSkillFilter] = useState("");

  // Join Request modal
  const [joiningTeam, setJoiningTeam] = useState<PublishedTeamSummaryDto | null>(null);
  const [desiredRole, setDesiredRole] = useState("");
  const [joinMessage, setJoinMessage] = useState("");
  const [sendingJoin, setSendingJoin] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Auto-select first open track
  useEffect(() => {
    if (availableTracks.length > 0 && !availableTracks.some((t) => t.id === selectedTrackId)) {
      setSelectedTrackId(availableTracks[0].id);
    }
  }, [availableTracks, selectedTrackId]);

  const activeTrack = useMemo(
    () => availableTracks.find((t) => t.id === selectedTrackId) || availableTracks[0] || null,
    [availableTracks, selectedTrackId]
  );
  const isRegistrationNotOpenYet = Boolean(
    activeTrack?.registrationOpensUtc && new Date(activeTrack.registrationOpensUtc).getTime() > Date.now()
  );

  useEffect(() => {
    studentApi
      .getProfile()
      .then((p) => {
        if (p?.skills) setProfileSkills(p.skills);
      })
      .catch(() => {});
  }, []);

  const loadIdeas = useCallback(async () => {
    if (!activeTrack) return;
    try {
      setIdeasLoading(true);
      const res = await studentApi.getProjectIdeas(activeTrack.id);
      setExistingIdeas(res?.existingIdeas || []);
      setMyIdeas(res?.myIdeas || []);
    } catch {
      setExistingIdeas([]);
      setMyIdeas([]);
    } finally {
      setIdeasLoading(false);
    }
  }, [activeTrack]);

  const loadExploreData = useCallback(async () => {
    if (!activeTrack) return;
    try {
      setExploreLoading(true);
      const [teamsRes, reqsRes] = await Promise.all([
        studentApi.explorePublishedTeams({
          trackId: activeTrack.id,
          search: searchQuery.trim() || undefined,
          skill: skillFilter.trim() || undefined,
        }),
        studentApi.getMyJoinRequests().catch(() => [] as TeamJoinRequestDto[]),
      ]);
      setPublishedTeams(teamsRes || []);
      setMyRequests(reqsRes || []);
    } catch {
      setPublishedTeams([]);
    } finally {
      setExploreLoading(false);
    }
  }, [activeTrack, searchQuery, skillFilter]);

  useEffect(() => {
    if (activeTab === "ideas") void loadIdeas();
  }, [activeTab, loadIdeas]);

  useEffect(() => {
    if (activeTab === "join") void loadExploreData();
  }, [activeTab, loadExploreData]);

  const filteredExistingIdeas = useMemo(() => {
    const q = ideaSearch.trim().toLowerCase();
    return existingIdeas.filter((idea) => {
      if (idea.claimedByTeamId) return false;
      if (ideaDomainFilter !== "ALL" && idea.domainTag !== ideaDomainFilter) return false;
      if (!q) return true;
      return (
        idea.title.toLowerCase().includes(q) ||
        idea.domainTag.toLowerCase().includes(q) ||
        (idea.abstract || "").toLowerCase().includes(q)
      );
    });
  }, [existingIdeas, ideaSearch, ideaDomainFilter]);

  const openSubmitIdeaModal = (editTarget?: ProjectIdeaItemDto) => {
    setIdeaError(null);
    if (editTarget) {
      setEditingIdea(editTarget);
      setIdeaTitle(editTarget.title);
      setIdeaDomain(editTarget.domainTag || PREDEFINED_DOMAINS[0]);
      setIdeaSdg(editTarget.sdgCode || "SDG-9");
      setIdeaProblem(editTarget.problemStatement || "");
      setIdeaSolution(editTarget.proposedSolution || "");
    } else {
      setEditingIdea(null);
      setIdeaTitle("");
      setIdeaDomain(PREDEFINED_DOMAINS[0]);
      setIdeaSdg("SDG-9");
      setIdeaProblem("");
      setIdeaSolution("");
    }
    setIdeaModalOpen(true);
  };

  const handleSaveIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrack) return;
    if (ideaTitle.trim().length < 5) {
      setIdeaError("Project title must be at least 5 characters.");
      return;
    }
    if (ideaProblem.trim().length < 20 || ideaSolution.trim().length < 20) {
      setIdeaError("Problem statement and proposed solution must each be at least 20 characters.");
      return;
    }
    try {
      setSubmittingIdea(true);
      setIdeaError(null);
      const payload = {
        academicTrackId: activeTrack.id,
        title: ideaTitle.trim(),
        domainTag: ideaDomain,
        sdgCode: ideaSdg,
        problemStatement: ideaProblem.trim(),
        proposedSolution: ideaSolution.trim(),
        abstract: `${ideaProblem.trim()}\n\nProposed Solution: ${ideaSolution.trim()}`,
      };
      if (editingIdea) {
        await studentApi.updateOwnProjectIdea(editingIdea.id, payload);
        setFeedbackBanner("Your project idea was updated and resubmitted for Coordinator review.");
      } else {
        await studentApi.submitProjectIdea(payload);
        setFeedbackBanner("Your idea was submitted to the Coordinator for approval.");
      }
      setIdeaModalOpen(false);
      await loadIdeas();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setIdeaError(msg || "Could not submit project idea.");
    } finally {
      setSubmittingIdea(false);
    }
  };

  const openCreateTeamModal = (idea: ProjectIdeaItemDto | null) => {
    setSelectedIdea(idea);
    setTeamName("");
    setCreatorRole("");
    setYourSkills(profileSkills.length > 0 ? [...profileSkills] : [""]);
    setRequiredRoles([""]);
    setRequiredSkills([""]);
    setPublishImmediately(activeTrack?.participationMode !== "Individual");
    setTeamNote("");
    setCustomTitle("");
    setCustomDomain(PREDEFINED_DOMAINS[0]);
    setCustomSdg("SDG-9");
    setCustomAbstract("");
    setCreateError(null);
    setCreateOpen(true);
  };

  const submitCreateTeam = async (publishNow: boolean) => {
    if (!activeTrack) return;
    if (teamName.trim().length < 2) {
      setCreateError("Team Name is required.");
      return;
    }
    if (creatorRole.trim().length < 2) {
      setCreateError("Your Role is required.");
      return;
    }
    const cleanYourSkills = yourSkills.map((s) => s.trim()).filter(Boolean);
    if (cleanYourSkills.length === 0) {
      setCreateError("Please add at least one skill in Your Skills.");
      return;
    }
    if (!selectedIdea && customTitle.trim().length < 5) {
      setCreateError("Project title must be at least 5 characters.");
      return;
    }
    if (!selectedIdea && customAbstract.trim().length < 20) {
      setCreateError("Project description must be at least 20 characters.");
      return;
    }
    try {
      setCreating(true);
      setCreateError(null);
      const isSolo = activeTrack.participationMode === "Individual";
      const baseAbstract = selectedIdea
        ? selectedIdea.abstract || `${selectedIdea.problemStatement}\n${selectedIdea.proposedSolution}`
        : customAbstract.trim();
      const finalAbstract =
        selectedIdea && teamNote.trim()
          ? `${baseAbstract}\n\nTeam Note: ${teamNote.trim()}`
          : baseAbstract;

      const cleanReqRoles = requiredRoles.map((r) => r.trim()).filter(Boolean);
      const cleanReqSkills = requiredSkills.map((s) => s.trim()).filter(Boolean);
      const combinedLookingFor = Array.from(new Set([...cleanReqRoles, ...cleanReqSkills]));

      await studentApi.createTeam({
        academicTrackId: activeTrack.id,
        projectIdeaId: selectedIdea?.id,
        teamName: teamName.trim(),
        title: selectedIdea ? selectedIdea.title : customTitle.trim(),
        abstract: finalAbstract,
        domainTag: selectedIdea ? selectedIdea.domainTag : customDomain,
        sdgCode: selectedIdea ? selectedIdea.sdgCode : customSdg,
        creatorRole: creatorRole.trim(),
        requiredSkillsCsv: !isSolo && publishNow && combinedLookingFor.length > 0 ? combinedLookingFor.join(",") : undefined,
        publishImmediately: !isSolo && publishNow,
      });

      // Best-effort sync of creator's skills to their student profile
      studentApi.updateProfile({ skills: cleanYourSkills }).catch(() => {});

      setCreateOpen(false);
      await onTeamCreated();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setCreateError(msg || "Could not create team.");
    } finally {
      setCreating(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCreateTeam(publishImmediately);
  };

  const handleSendJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joiningTeam) return;
    if (!desiredRole.trim()) {
      setJoinError("Please specify the role or skill you will contribute.");
      return;
    }
    try {
      setSendingJoin(true);
      setJoinError(null);
      await studentApi.sendJoinRequest(joiningTeam.teamId, {
        desiredRole: desiredRole.trim(),
        message: joinMessage.trim() || undefined,
      });
      setJoiningTeam(null);
      setDesiredRole("");
      setJoinMessage("");
      setFeedbackBanner(`Join request sent to ${joiningTeam.teamName}.`);
      await loadExploreData();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setJoinError(msg || "Failed to send join request.");
    } finally {
      setSendingJoin(false);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    try {
      await studentApi.cancelJoinRequest(requestId);
      setFeedbackBanner("Join request cancelled.");
      await loadExploreData();
    } catch {
      // keep silent
    }
  };

  const requestByTeamId = useMemo(() => {
    const map = new Map<string, TeamJoinRequestDto>();
    for (const r of myRequests) {
      if (r.status === "Pending" || !map.has(r.projectTeamId)) {
        map.set(r.projectTeamId, r);
      }
    }
    return map;
  }, [myRequests]);

  if (tracksLoading) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-[var(--text-secondary)]">
          Loading active project window...
        </CardContent>
      </Card>
    );
  }

  if (availableTracks.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-2">
          <Users className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
          <p className="text-base font-semibold text-[var(--text-primary)]">No Open Project Window</p>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Your department has not opened a project registration window for your current semester yet.
          </p>
        </CardContent>
      </Card>
    );
  }

  const isSoloTrack = activeTrack?.participationMode === "Individual";
  const allBankProjects = useMemo(() => {
    const ownApproved = myIdeas.filter((i) => i.status === "Approved" && !i.claimedByTeamId);
    const seen = new Set(ownApproved.map((i) => i.id));
    return [...ownApproved, ...existingIdeas.filter((i) => !seen.has(i.id))];
  }, [myIdeas, existingIdeas]);

  if (createOpen && activeTrack) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Create Project Team</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {activeTrack.name} · Team size: {activeTrack.minTeamSize}–{activeTrack.maxTeamSize} members
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCreateOpen(false)}
            className="shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            Back to Ideas & Teams
          </Button>
        </div>

        {createError && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
            {createError}
          </div>
        )}

        <form onSubmit={handleCreateTeam} className="space-y-5">
          {/* 1. Project Selection */}
          <Card className="border-[var(--border-subtle)] bg-[var(--surface-primary)]">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">1. Project Selection</CardTitle>
              <CardDescription className="text-xs">
                Select an approved project from the Department Project Bank, or enter a custom project.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Department Project Bank *
                </label>
                <select
                  value={selectedIdea?.id || "__custom__"}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "__custom__") {
                      setSelectedIdea(null);
                    } else {
                      const found = allBankProjects.find((p) => p.id === val) || null;
                      setSelectedIdea(found);
                    }
                  }}
                  className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-3 bg-[var(--surface-primary)]"
                >
                  {allBankProjects.length > 0 && (
                    <optgroup label="Approved Department & Own Ideas">
                      {allBankProjects.map((idea) => (
                        <option key={idea.id} value={idea.id}>
                          {idea.title} ({idea.domainTag})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <option value="__custom__">+ Enter Custom Project Details</option>
                </select>
              </div>

              {selectedIdea ? (
                <div className="p-3.5 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border-subtle)] space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="success" size="sm">Selected Project</Badge>
                    <Badge variant="neutral" size="sm">{selectedIdea.domainTag}</Badge>
                    {selectedIdea.sdgCode && (
                      <span className="text-[11px] font-mono text-[var(--text-secondary)]">{selectedIdea.sdgCode}</span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{selectedIdea.title}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {selectedIdea.problemStatement || selectedIdea.abstract}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <Input
                    label="Project Title *"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g., AI Attendance Tracker"
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Domain</label>
                      <select
                        value={customDomain}
                        onChange={(e) => setCustomDomain(e.target.value)}
                        className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-2.5 bg-[var(--surface-primary)]"
                      >
                        {PREDEFINED_DOMAINS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">UN SDG Goal</label>
                      <select
                        value={customSdg}
                        onChange={(e) => setCustomSdg(e.target.value)}
                        className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-2.5 bg-[var(--surface-primary)]"
                      >
                        {UN_SDG_GOALS.map((g) => (
                          <option key={g.code} value={g.code}>{formatSdgLabel(g.code)}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <Textarea
                    label="Project Description *"
                    value={customAbstract}
                    onChange={(e) => setCustomAbstract(e.target.value)}
                    placeholder="Brief summary of what you plan to build (min 20 chars)"
                    rows={3}
                    required
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Team Name & Your Role / Skills */}
          <Card className="border-[var(--border-subtle)] bg-[var(--surface-primary)]">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">2. Team Details &amp; Your Role</CardTitle>
              <CardDescription className="text-xs">
                Enter your team name, your role, and the skills you bring to the project.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Team Name *"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g., CodeCrafters"
                  required
                />
                <Input
                  label="Your Role *"
                  value={creatorRole}
                  onChange={(e) => setCreatorRole(e.target.value)}
                  placeholder="e.g., Backend Developer"
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Your Skills *
                </label>
                <div className="space-y-2">
                  {yourSkills.map((sk, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        value={sk}
                        onChange={(e) => {
                          const next = [...yourSkills];
                          next[idx] = e.target.value;
                          setYourSkills(next);
                        }}
                        placeholder={`Skill ${idx + 1} (e.g., React, Node.js, Python)`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (yourSkills.length === 1) setYourSkills([""]);
                          else setYourSkills(yourSkills.filter((_, i) => i !== idx));
                        }}
                        className="p-2 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        aria-label="Remove skill"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setYourSkills([...yourSkills, ""])}
                  className="w-full"
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Add Skill
                </Button>
              </div>

              {selectedIdea && (
                <Textarea
                  label="Description / Team Note (optional)"
                  value={teamNote}
                  onChange={(e) => setTeamNote(e.target.value)}
                  placeholder="Optional: Share your planned tech stack, schedule, or note for teammates..."
                  rows={2}
                />
              )}
            </CardContent>
          </Card>

          {/* 3. Team Visibility & Recruitment */}
          {!isSoloTrack && (
            <Card className="border-[var(--border-subtle)] bg-[var(--surface-primary)]">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">3. Team Visibility</CardTitle>
                <CardDescription className="text-xs">
                  Choose whether other eligible students in your semester can see and request to join your team.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Publish team for other students to join? *
                  </label>
                  <select
                    value={publishImmediately ? "yes" : "no"}
                    onChange={(e) => setPublishImmediately(e.target.value === "yes")}
                    className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-3 bg-[var(--surface-primary)]"
                  >
                    <option value="yes">Yes — Open for Joining</option>
                    <option value="no">No — Private (Invite Only)</option>
                  </select>
                </div>

                {publishImmediately && (
                  <div className="space-y-4 pt-3 border-t border-[var(--border-subtle)]">
                    {/* Required Roles */}
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-[var(--text-secondary)]">
                        Required Roles
                      </label>
                      <div className="space-y-2">
                        {requiredRoles.map((role, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <Input
                              value={role}
                              onChange={(e) => {
                                const next = [...requiredRoles];
                                next[idx] = e.target.value;
                                setRequiredRoles(next);
                              }}
                              placeholder={`Required Role ${idx + 1} (e.g., Frontend Developer)`}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (requiredRoles.length === 1) setRequiredRoles([""]);
                                else setRequiredRoles(requiredRoles.filter((_, i) => i !== idx));
                              }}
                              className="p-2 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              aria-label="Remove required role"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setRequiredRoles([...requiredRoles, ""])}
                        className="w-full"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1.5" />
                        Add Role
                      </Button>
                    </div>

                    {/* Required Skills */}
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-[var(--text-secondary)]">
                        Required Skills
                      </label>
                      <div className="space-y-2">
                        {requiredSkills.map((sk, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <Input
                              value={sk}
                              onChange={(e) => {
                                const next = [...requiredSkills];
                                next[idx] = e.target.value;
                                setRequiredSkills(next);
                              }}
                              placeholder={`Required Skill ${idx + 1} (e.g., React, Figma, Python)`}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (requiredSkills.length === 1) setRequiredSkills([""]);
                                else setRequiredSkills(requiredSkills.filter((_, i) => i !== idx));
                              }}
                              className="p-2 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              aria-label="Remove required skill"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setRequiredSkills([...requiredSkills, ""])}
                        className="w-full"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1.5" />
                        Add Skill
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 pb-4">
            <p className="text-xs text-[var(--text-secondary)]">
              {(activeTrack.minTeamSize ?? 2) > 1
                ? `Team starts with 1/${activeTrack.minTeamSize ?? 2} required members. Once ${(activeTrack.minTeamSize ?? 2) - 1} more teammate(s) join, you can Submit for Approval.`
                : "All team size requirements are met."}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
              <Button type="button" variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={creating}
                onClick={() => void submitCreateTeam(false)}
              >
                Save as Draft
              </Button>
              {!isSoloTrack && publishImmediately && (
                <Button type="submit" variant="primary" size="sm" isLoading={creating}>
                  Publish Team
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {feedbackBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-medium hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Clean Project Window Header */}
      {activeTrack && (
        <Card className="border-[var(--border-subtle)] bg-[var(--surface-primary)]">
          <CardContent className="py-4 px-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" size="sm">Open Window</Badge>
                {activeTrack.subjectCode && (
                  <span className="text-xs font-mono text-[var(--text-muted)]">{activeTrack.subjectCode}</span>
                )}
                {availableTracks.length > 1 && (
                  <select
                    value={activeTrack.id}
                    onChange={(e) => setSelectedTrackId(e.target.value)}
                    className="text-xs border border-[var(--border-subtle)] rounded px-2 py-1 bg-[var(--surface-primary)]"
                  >
                    {availableTracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">{activeTrack.name}</h2>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {isSoloTrack
                    ? "Individual project"
                    : `Team size: ${activeTrack.minTeamSize}–${activeTrack.maxTeamSize} members`}
                </span>
                {activeTrack.proposalDeadlineUtc && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Deadline: {new Date(activeTrack.proposalDeadlineUtc).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeTrack.description && (
                <Button variant="secondary" size="sm" onClick={() => setGuidelinesTrack(activeTrack)}>
                  <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                  Guidelines
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openSubmitIdeaModal()}
                disabled={isRegistrationNotOpenYet}
                title={isRegistrationNotOpenYet ? "Registration has not opened yet" : undefined}
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Propose Own Idea
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => openCreateTeamModal(allBankProjects[0] ?? null)}
                disabled={isRegistrationNotOpenYet}
                title={isRegistrationNotOpenYet ? "Registration has not opened yet" : undefined}
              >
                <Users className="w-3.5 h-3.5 mr-1.5" />
                Create Team
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isRegistrationNotOpenYet && activeTrack?.registrationOpensUtc && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Registration opens on {new Date(activeTrack.registrationOpensUtc).toLocaleString()}.</strong>{" "}
          You can browse approved project ideas right now — creating or joining teams will unlock automatically once registration opens.
        </div>
      )}

      {/* Primary 2-Tab Navigation */}
      <div className="flex items-center gap-1 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setActiveTab("ideas")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "ideas"
              ? "border-[var(--brand-primary)] text-[var(--brand-primary)]"
              : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          1. Pick Project Idea
        </button>
        {!isSoloTrack && (
          <button
            type="button"
            onClick={() => setActiveTab("join")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "join"
                ? "border-[var(--brand-primary)] text-[var(--brand-primary)]"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Compass className="w-4 h-4" />
            2. Join Existing Team
          </button>
        )}
      </div>

      {/* TAB 1: IDEA-FIRST SELECTION */}
      {activeTab === "ideas" && (
        <div className="space-y-6">
          {/* My Submitted Ideas */}
          {myIdeas.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">My Proposed Ideas</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {myIdeas.map((idea) => (
                  <Card key={idea.id} className="border-[var(--border-subtle)]">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[var(--text-primary)]">{idea.title}</p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {idea.domainTag} · {idea.sdgCode}
                          </p>
                        </div>
                        <Badge
                          variant={
                            idea.status === "Approved"
                              ? "success"
                              : idea.status === "RevisionRequested"
                              ? "warning"
                              : idea.status === "Rejected"
                              ? "danger"
                              : "neutral"
                          }
                          size="sm"
                        >
                          {idea.status === "PendingApproval" ? "Awaiting Review" : idea.status}
                        </Badge>
                      </div>
                      {idea.reviewRemarks && (
                        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                          Coordinator note: {idea.reviewRemarks}
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        {idea.status === "RevisionRequested" && (
                          <Button variant="secondary" size="sm" onClick={() => openSubmitIdeaModal(idea)}>
                            <Edit3 className="w-3.5 h-3.5 mr-1" />
                            Edit & Resubmit
                          </Button>
                        )}
                        {idea.status === "Approved" && !idea.claimedByTeamId && (
                          <Button variant="primary" size="sm" onClick={() => openCreateTeamModal(idea)}>
                            Create Team with This Idea
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Department Approved Idea Bank */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Department Approved Ideas ({filteredExistingIdeas.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Pick an approved idea to start your team, or propose your own idea above.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={ideaSearch}
                    onChange={(e) => setIdeaSearch(e.target.value)}
                    placeholder="Search ideas..."
                    className="pl-8 h-8 text-xs"
                  />
                </div>
                <select
                  value={ideaDomainFilter}
                  onChange={(e) => setIdeaDomainFilter(e.target.value)}
                  className="h-8 text-xs border border-[var(--border-subtle)] rounded-md px-2 bg-[var(--surface-primary)]"
                >
                  <option value="ALL">All Domains</option>
                  {PREDEFINED_DOMAINS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {ideasLoading ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-[var(--text-secondary)]">
                  Loading department ideas...
                </CardContent>
              </Card>
            ) : filteredExistingIdeas.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center space-y-3">
                  <Lightbulb className="w-7 h-7 mx-auto text-[var(--text-muted)]" />
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">No pre-approved ideas available</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Propose your own project idea for Coordinator approval, or start directly with a custom proposal.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <Button variant="primary" size="sm" onClick={() => openSubmitIdeaModal()}>
                      Propose Own Idea
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => openCreateTeamModal(null)}>
                      Start Custom Project
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredExistingIdeas.map((idea) => (
                  <Card key={idea.id} className="border-[var(--border-subtle)] hover:border-[var(--border-default)] transition-colors">
                    <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="neutral" size="sm">{idea.domainTag}</Badge>
                          {idea.sdgCode && (
                            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-secondary)] text-[var(--text-secondary)]">
                              {idea.sdgCode}
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-[var(--text-primary)]">{idea.title}</h4>
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-3">
                          {idea.problemStatement || idea.abstract}
                        </p>
                      </div>
                      <div className="flex justify-end pt-1">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openCreateTeamModal(idea)}
                          disabled={isRegistrationNotOpenYet}
                        >
                          {isRegistrationNotOpenYet ? "Opens Soon" : "Select & Create Team"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: JOIN EXISTING TEAM */}
      {activeTab === "join" && !isSoloTrack && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search teams by project title, team name, or domain..."
                className="pl-9"
              />
            </div>
            <Input
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              placeholder="Filter by skill (e.g. React, Python)"
              className="sm:w-64"
            />
          </div>

          {profileSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[var(--text-muted)]">Your skills:</span>
              {profileSkills.map((sk) => (
                <button
                  key={sk}
                  type="button"
                  onClick={() => setSkillFilter(skillFilter === sk ? "" : sk)}
                  className={`px-2 py-0.5 rounded-full border transition-colors ${
                    skillFilter.toLowerCase() === sk.toLowerCase()
                      ? "bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]"
                      : "bg-[var(--surface-secondary)] text-[var(--text-secondary)] border-[var(--border-subtle)]"
                  }`}
                >
                  {sk}
                </button>
              ))}
            </div>
          )}

          {exploreLoading ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-[var(--text-secondary)]">
                Loading open teams...
              </CardContent>
            </Card>
          ) : publishedTeams.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-[var(--text-secondary)]">
                No open teams found matching your filters. Pick an idea in &quot;1. Pick Project Idea&quot; to start your own team.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {publishedTeams.map((team) => {
                const existingReq = requestByTeamId.get(team.teamId);
                return (
                  <Card key={team.teamId} className="border-[var(--border-subtle)]">
                    <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[var(--text-primary)]">{team.title}</p>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {team.teamName || team.teamCode} · Lead: {team.members.find((m) => m.isTeamLead)?.fullName || "Team Lead"}
                            </p>
                          </div>
                          <Badge variant="neutral" size="sm">
                            {team.currentMemberCount}/{team.maxTeamSize}
                          </Badge>
                        </div>
                        {team.domainTag && (
                          <span className="inline-block text-[11px] px-2 py-0.5 rounded bg-[var(--surface-secondary)] text-[var(--text-secondary)]">
                            {team.domainTag}
                          </span>
                        )}
                        {team.requiredSkills.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {team.requiredSkills.map((sk) => {
                              const isMatch = profileSkills.some((p) => p.toLowerCase() === sk.toLowerCase());
                              return (
                                <span
                                  key={sk}
                                  className={`text-[11px] px-2 py-0.5 rounded border ${
                                    isMatch
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-medium"
                                      : "bg-[var(--surface-primary)] text-[var(--text-secondary)] border-[var(--border-subtle)]"
                                  }`}
                                >
                                  {sk}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        {existingReq?.status === "Pending" ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleCancelRequest(existingReq.id)}
                          >
                            <XCircle className="w-3.5 h-3.5 mr-1" />
                            Cancel Request
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={team.availableSlots <= 0}
                            onClick={() => {
                              setJoiningTeam(team);
                              setJoinError(null);
                            }}
                          >
                            <Send className="w-3.5 h-3.5 mr-1" />
                            {team.availableSlots > 0 ? "Request to Join" : "Team Full"}
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Guidelines Modal */}
      <Modal
        isOpen={Boolean(guidelinesTrack)}
        onClose={() => setGuidelinesTrack(null)}
        title={guidelinesTrack?.name || "Project Guidelines"}
        size="md"
      >
        <div className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
          {guidelinesTrack?.description}
        </div>
      </Modal>

      {/* Submit / Edit Own Idea Modal */}
      <Modal
        isOpen={ideaModalOpen}
        onClose={() => setIdeaModalOpen(false)}
        title={editingIdea ? "Edit & Resubmit Project Idea" : "Propose Your Project Idea"}
        size="lg"
      >
        <form onSubmit={handleSaveIdea} className="space-y-4">
          {ideaError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
              {ideaError}
            </div>
          )}
          <Input
            label="Project Title"
            value={ideaTitle}
            onChange={(e) => setIdeaTitle(e.target.value)}
            placeholder="e.g., Smart Campus Energy Monitor"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Domain</label>
              <select
                value={ideaDomain}
                onChange={(e) => setIdeaDomain(e.target.value)}
                className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-2.5 bg-[var(--surface-primary)]"
              >
                {PREDEFINED_DOMAINS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">UN SDG Goal</label>
              <select
                value={ideaSdg}
                onChange={(e) => setIdeaSdg(e.target.value)}
                className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-2.5 bg-[var(--surface-primary)]"
              >
                {UN_SDG_GOALS.map((g) => (
                  <option key={g.code} value={g.code}>{formatSdgLabel(g.code)}</option>
                ))}
              </select>
            </div>
          </div>
          <Textarea
            label="Problem Statement"
            value={ideaProblem}
            onChange={(e) => setIdeaProblem(e.target.value)}
            placeholder="What real-world problem does this solve? (min 20 chars)"
            rows={3}
            required
          />
          <Textarea
            label="Proposed Solution"
            value={ideaSolution}
            onChange={(e) => setIdeaSolution(e.target.value)}
            placeholder="Briefly describe your technical approach (min 20 chars)"
            rows={3}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIdeaModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={submittingIdea}>
              Submit for Coordinator Approval
            </Button>
          </div>
        </form>
      </Modal>

      {/* Join Request Modal */}
      <Modal
        isOpen={Boolean(joiningTeam)}
        onClose={() => setJoiningTeam(null)}
        title={`Request to Join ${joiningTeam?.teamName || "Team"}`}
        size="md"
      >
        <form onSubmit={handleSendJoinRequest} className="space-y-4">
          {joinError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
              {joinError}
            </div>
          )}
          <Input
            label="Your Role / Skill Contribution"
            value={desiredRole}
            onChange={(e) => setDesiredRole(e.target.value)}
            placeholder="e.g., Frontend Developer (React)"
            required
          />
          <Textarea
            label="Short Note to Team Lead (optional)"
            value={joinMessage}
            onChange={(e) => setJoinMessage(e.target.value)}
            placeholder="Mention your relevant skills or experience..."
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setJoiningTeam(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={sendingJoin}>
              Send Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
