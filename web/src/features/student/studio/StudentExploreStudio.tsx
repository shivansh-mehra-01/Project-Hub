"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  Lightbulb,
  PlusCircle,
  Search,
  Send,
  Sparkles,
  CheckCircle2,
  Archive,
  Plus,
  Trash2,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import { StudioShell } from "./StudioShell";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { TabBar } from "@/design-system/patterns/TabBar";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioDrawer,
  StudioEmptyState,
  StudioSkeleton,
  statusToTone,
} from "./StudioPrimitives";

type ExploreTab = "teams" | "ideas" | "create";

export function StudentExploreStudio() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ExploreTab>("teams");
  const [search, setSearch] = useState("");
  const [trackFilter, setTrackFilter] = useState("");
  const [busy, setBusy] = useState(false);

  // Join Request Drawer
  const [joinTargetTeamId, setJoinTargetTeamId] = useState<string | null>(null);
  const [joinTargetTitle, setJoinTargetTitle] = useState("");
  const [desiredRole, setDesiredRole] = useState("Full-Stack Developer");
  const [joinMessage, setJoinMessage] = useState("");

  // Submit / Edit Idea Drawer
  const [ideaDrawerOpen, setIdeaDrawerOpen] = useState(false);
  const [editingIdeaId, setEditingIdeaId] = useState<string | null>(null);
  const [ideaTitle, setIdeaTitle] = useState("");
  const [ideaProblem, setIdeaProblem] = useState("");
  const [ideaSolution, setIdeaSolution] = useState("");
  const [ideaDomain, setIdeaDomain] = useState("");
  const [ideaTrackId, setIdeaTrackId] = useState("");
  const [similarityResult, setSimilarityResult] = useState<{
    maxSimilarity?: number;
    matches?: { title: string; similarityScore: number }[];
  } | null>(null);

  // Create Team Form
  const [selectedBankIdeaId, setSelectedBankIdeaId] = useState("");
  const [teamTitle, setTeamTitle] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamAbstract, setTeamAbstract] = useState("");
  const [teamDomain, setTeamDomain] = useState("");
  const [teamTrackId, setTeamTrackId] = useState("");
  const [creatorRole, setCreatorRole] = useState("");
  const [yourSkills, setYourSkills] = useState<string[]>([""]);
  const [requiredRoles, setRequiredRoles] = useState<string[]>([""]);
  const [requiredSkills, setRequiredSkills] = useState<string[]>([""]);
  const [teamNote, setTeamNote] = useState("");
  const [publishImmediately, setPublishImmediately] = useState(true);

  const dashboardQuery = useQuery({
    queryKey: ["student", "dashboard"],
    queryFn: () => studentApi.getDashboard(),
  });

  const tracksQuery = useQuery({
    queryKey: ["student", "tracks"],
    queryFn: () => studentApi.getAvailableTracks(),
  });

  const teamsQuery = useQuery({
    queryKey: ["student", "explore-teams", trackFilter, search],
    queryFn: () =>
      studentApi.explorePublishedTeams({
        trackId: trackFilter || undefined,
        search: search.trim() || undefined,
      }),
    enabled: tab === "teams",
  });

  const myRequestsQuery = useQuery({
    queryKey: ["student", "my-join-requests"],
    queryFn: () => studentApi.getMyJoinRequests(),
    enabled: tab === "teams",
  });

  const ideasQuery = useQuery({
    queryKey: ["student", "project-ideas", teamTrackId || trackFilter],
    queryFn: () => studentApi.getProjectIdeas((teamTrackId || trackFilter) || undefined),
    enabled: tab === "ideas" || tab === "create",
  });

  const archiveQuery = useQuery({
    queryKey: ["student", "archived-projects", search],
    queryFn: () => studentApi.getArchivedProjects({ search: search.trim() || undefined }),
    enabled: tab === "ideas",
  });

  const dashboard = dashboardQuery.data;
  const tracks = tracksQuery.data || [];

  const handleSendJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinTargetTeamId) return;
    setBusy(true);
    try {
      await studentApi.sendJoinRequest(joinTargetTeamId, {
        desiredRole: desiredRole.trim() || "Developer",
        message: joinMessage.trim() || undefined,
      });
      showToast("Join request sent!", "success");
      setJoinTargetTeamId(null);
      setJoinMessage("");
      queryClient.invalidateQueries({ queryKey: ["student", "explore-teams"] });
      queryClient.invalidateQueries({ queryKey: ["student", "my-join-requests"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send join request.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelJoinRequest = async (requestId: string) => {
    setBusy(true);
    try {
      await studentApi.cancelJoinRequest(requestId);
      showToast("Join request cancelled.", "info");
      queryClient.invalidateQueries({ queryKey: ["student", "explore-teams"] });
      queryClient.invalidateQueries({ queryKey: ["student", "my-join-requests"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel request.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCheckSimilarity = async () => {
    if (!ideaTitle.trim()) {
      showToast("Enter an idea title first.", "warning");
      return;
    }
    setBusy(true);
    try {
      const res = await studentApi.checkSimilarity({
        title: ideaTitle.trim(),
        abstract: `${ideaProblem} ${ideaSolution}`.trim() || ideaTitle.trim(),
      });
      setSimilarityResult({
        maxSimilarity: res.similarityScorePct,
        matches: res.similarProjectTitle
          ? [{ title: res.similarProjectTitle, similarityScore: res.similarityScorePct }]
          : [],
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Similarity check failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    setBusy(true);
    try {
      const payload = {
        academicTrackId: ideaTrackId || undefined,
        title: ideaTitle.trim(),
        problemStatement: ideaProblem.trim() || undefined,
        proposedSolution: ideaSolution.trim() || undefined,
        domainTag: ideaDomain.trim() || undefined,
      };
      if (editingIdeaId) {
        await studentApi.updateOwnProjectIdea(editingIdeaId, payload);
        showToast("Project idea updated.", "success");
      } else {
        await studentApi.submitProjectIdea(payload);
        showToast("Project idea submitted for review.", "success");
      }
      setIdeaDrawerOpen(false);
      setEditingIdeaId(null);
      setIdeaTitle("");
      setIdeaProblem("");
      setIdeaSolution("");
      setIdeaDomain("");
      setSimilarityResult(null);
      queryClient.invalidateQueries({ queryKey: ["student", "project-ideas"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not submit idea.", "error");
    } finally {
      setBusy(false);
    }
  };

  const bankIdeas = React.useMemo(() => {
    const data = ideasQuery.data;
    if (!data) return [];
    const ownApproved = (data.myIdeas || []).filter((i) => i.status === "Approved" && !i.claimedByTeamId);
    const seen = new Set(ownApproved.map((i) => i.id));
    return [...ownApproved, ...(data.existingIdeas || []).filter((i) => !seen.has(i.id))];
  }, [ideasQuery.data]);

  const selectedBankIdea = React.useMemo(
    () => bankIdeas.find((i) => i.id === selectedBankIdeaId) || null,
    [bankIdeas, selectedBankIdeaId]
  );

  React.useEffect(() => {
    if (!selectedBankIdeaId && bankIdeas.length > 0 && selectedBankIdeaId !== "__custom__") {
      setSelectedBankIdeaId(bankIdeas[0].id);
    }
  }, [bankIdeas, selectedBankIdeaId]);

  const submitExploreCreateTeam = async (publishNow: boolean) => {
    if (teamName.trim().length < 2) {
      showToast("Team Name is required.", "warning");
      return;
    }
    if (creatorRole.trim().length < 2) {
      showToast("Your Role is required.", "warning");
      return;
    }
    const cleanYourSkills = yourSkills.map((s) => s.trim()).filter(Boolean);
    if (cleanYourSkills.length === 0) {
      showToast("Please add at least one skill in Your Skills.", "warning");
      return;
    }
    if (!selectedBankIdea && (!teamTitle.trim() || teamAbstract.trim().length < 20)) {
      showToast("Project title and description (min 20 chars) are required.", "warning");
      return;
    }
    setBusy(true);
    try {
      const baseAbstract = selectedBankIdea
        ? selectedBankIdea.abstract || `${selectedBankIdea.problemStatement || ""}\n${selectedBankIdea.proposedSolution || ""}`.trim()
        : teamAbstract.trim();
      const finalAbstract =
        selectedBankIdea && teamNote.trim()
          ? `${baseAbstract}\n\nTeam Note: ${teamNote.trim()}`
          : baseAbstract;
      const cleanReqRoles = requiredRoles.map((r) => r.trim()).filter(Boolean);
      const cleanReqSkills = requiredSkills.map((s) => s.trim()).filter(Boolean);
      const combinedLookingFor = Array.from(new Set([...cleanReqRoles, ...cleanReqSkills]));

      await studentApi.createTeam({
        academicTrackId: teamTrackId || tracks[0]?.id || undefined,
        projectIdeaId: selectedBankIdea?.id,
        teamName: teamName.trim(),
        title: selectedBankIdea ? selectedBankIdea.title : teamTitle.trim(),
        abstract: finalAbstract,
        domainTag: selectedBankIdea ? selectedBankIdea.domainTag : teamDomain.trim() || undefined,
        sdgCode: selectedBankIdea ? selectedBankIdea.sdgCode : undefined,
        creatorRole: creatorRole.trim(),
        requiredSkillsCsv: publishNow && combinedLookingFor.length > 0 ? combinedLookingFor.join(",") : undefined,
        publishImmediately: publishNow,
      });
      studentApi.updateProfile({ skills: cleanYourSkills }).catch(() => {});
      showToast(publishNow ? "Team published! Redirecting to your workspace..." : "Draft team saved! Redirecting to your workspace...", "success");
      queryClient.invalidateQueries({ queryKey: ["student"] });
      router.push("/student");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create team.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitExploreCreateTeam(publishImmediately);
  };

  return (
    <StudioShell
      studentName={dashboard?.identity.fullName}
      usn={dashboard?.identity.usn}
      sessionName={dashboard?.activeSession?.sessionName}
      allocationState={dashboard?.allocationState}
      unreadNotifications={dashboard?.unreadNotificationsCount}
    >
      <div className="space-y-6">
        <PageHeader
          title="Explore Teams & Project Bank"
          description="Discover open teams, browse approved ideas, or launch your own project team."
        />

        <TabBar
          ariaLabel="Explore Sections"
          activeTab={tab}
          onChange={(id) => setTab(id as ExploreTab)}
          tabs={[
            { id: "teams", label: "Open Teams", icon: <Users className="h-3.5 w-3.5" /> },
            { id: "ideas", label: "Project Bank", icon: <Lightbulb className="h-3.5 w-3.5" /> },
            { id: "create", label: "Start a Team", icon: <PlusCircle className="h-3.5 w-3.5" /> },
          ]}
        />

        {/* Search & Track Filter Bar (for Teams & Ideas) */}
        {tab !== "create" && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by title, skill, or domain..."
                  className="w-64 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              {tracks.length > 1 && (
                <select
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  aria-label="Filter by academic track"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">All Tracks</option>
                  {tracks.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {tab === "ideas" && (
              <StudioButton
                size="sm"
                onClick={() => {
                  setEditingIdeaId(null);
                  setIdeaTitle("");
                  setIdeaProblem("");
                  setIdeaSolution("");
                  setIdeaDomain("");
                  setSimilarityResult(null);
                  setIdeaDrawerOpen(true);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" /> Propose New Idea
              </StudioButton>
            )}
          </div>
        )}

        {/* TAB 1: Open Teams */}
        {tab === "teams" && (
          <div className="space-y-6">
            {(myRequestsQuery.data || []).filter((r) => r.status === "Pending").length > 0 && (
              <StudioCard className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Your Outgoing Join Requests
                </h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(myRequestsQuery.data || [])
                    .filter((r) => r.status === "Pending")
                    .map((req) => (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3 py-2 dark:border-slate-800"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {req.projectTitle} ({req.teamCode})
                          </p>
                          <p className="text-[11px] text-slate-500">Role: {req.desiredRole}</p>
                        </div>
                        <StudioButton
                          size="sm"
                          variant="ghost"
                          loading={busy}
                          onClick={() => handleCancelJoinRequest(req.id)}
                        >
                          Cancel
                        </StudioButton>
                      </div>
                    ))}
                </div>
              </StudioCard>
            )}

            {teamsQuery.isLoading ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <StudioSkeleton className="h-48" />
                <StudioSkeleton className="h-48" />
                <StudioSkeleton className="h-48" />
              </div>
            ) : (teamsQuery.data || []).length === 0 ? (
              <StudioEmptyState
                icon={<Users className="h-5 w-5" />}
                title="No open teams found"
                description="Try clearing your filters or start your own team in the Start a Team tab."
                action={
                  <StudioButton size="sm" onClick={() => setTab("create")}>
                    Start a Team
                  </StudioButton>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {(teamsQuery.data || []).map((t) => (
                  <StudioCard key={t.teamId} className="flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <StudioBadge tone="indigo">{t.teamCode}</StudioBadge>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {t.availableSlots} slot{t.availableSlots === 1 ? "" : "s"} left
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.title}
                      </h3>
                      <p className="line-clamp-3 text-xs text-slate-600 dark:text-slate-300">
                        {t.abstract}
                      </p>
                      {t.requiredSkills?.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {t.requiredSkills.slice(0, 4).map((sk) => (
                            <StudioBadge key={sk} tone="neutral">
                              {sk}
                            </StudioBadge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.academicTrackName}
                      </span>
                      {t.myJoinRequestStatus === "Pending" ? (
                        <StudioBadge tone="amber">Requested</StudioBadge>
                      ) : (
                        <StudioButton
                          size="sm"
                          onClick={() => {
                            setJoinTargetTeamId(t.teamId);
                            setJoinTargetTitle(t.title);
                          }}
                        >
                          <Send className="h-3.5 w-3.5" /> Request to Join
                        </StudioButton>
                      )}
                    </div>
                  </StudioCard>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Project Bank & Ideas */}
        {tab === "ideas" && (
          <div className="space-y-6">
            {ideasQuery.isLoading ? (
              <div className="grid gap-4 md:grid-cols-2">
                <StudioSkeleton className="h-40" />
                <StudioSkeleton className="h-40" />
              </div>
            ) : (
              <>
                {(ideasQuery.data?.myIdeas || []).length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      My Submitted Ideas
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2">
                      {(ideasQuery.data?.myIdeas || []).map((idea) => (
                        <StudioCard key={idea.id} className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <StudioBadge tone="indigo">{idea.domainTag || "Research"}</StudioBadge>
                            <StudioBadge tone={statusToTone(idea.status)}>{idea.status}</StudioBadge>
                          </div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {idea.title}
                          </h3>
                          <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                            {idea.abstract || idea.problemStatement}
                          </p>
                          {idea.reviewRemarks && (
                            <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                              <strong>Review:</strong> {idea.reviewRemarks}
                            </p>
                          )}
                          <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800">
                            <span className="text-slate-400">{idea.trackName}</span>
                            {(idea.status === "RevisionRequested" ||
                              idea.status === "PendingApproval") && (
                              <StudioButton
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setEditingIdeaId(idea.id);
                                  setIdeaTitle(idea.title);
                                  setIdeaProblem(idea.problemStatement || "");
                                  setIdeaSolution(idea.proposedSolution || "");
                                  setIdeaDomain(idea.domainTag || "");
                                  setIdeaTrackId(idea.academicTrackId || "");
                                  setSimilarityResult(null);
                                  setIdeaDrawerOpen(true);
                                }}
                              >
                                Edit Idea
                              </StudioButton>
                            )}
                          </div>
                        </StudioCard>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Approved & Faculty Ideas
                  </h2>
                  {(ideasQuery.data?.existingIdeas || []).length === 0 ? (
                    <StudioEmptyState
                      icon={<Lightbulb className="h-5 w-5" />}
                      title="No project ideas in bank"
                      description="Propose your own project idea for coordinator approval."
                    />
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {(ideasQuery.data?.existingIdeas || []).map((idea) => (
                        <StudioCard key={idea.id} className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <StudioBadge tone="indigo">{idea.domainTag || "Research"}</StudioBadge>
                            <StudioBadge tone={statusToTone(idea.status)}>{idea.status}</StudioBadge>
                          </div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {idea.title}
                          </h3>
                          <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                            {idea.abstract || idea.problemStatement}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {idea.trackName} • By {idea.submittedByName}
                          </p>
                        </StudioCard>
                      ))}
                    </div>
                  )}
                </div>

                {/* Archived Past Projects */}
                {(archiveQuery.data || []).length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Archive className="h-4 w-4 text-slate-500" />
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Past Cohort Archive
                      </h2>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      {(archiveQuery.data || []).slice(0, 6).map((arch) => (
                        <StudioCard key={arch.teamId} padding="p-4" className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {arch.title}
                            </span>
                            <StudioBadge tone="neutral">{arch.academicYear}</StudioBadge>
                          </div>
                          <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {arch.abstract}
                          </p>
                        </StudioCard>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: Start a Team */}
        {tab === "create" && (
          <StudioCard className="mx-auto max-w-2xl space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Create Team
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a project from the department Project Bank, add your role &amp; skills, and choose team visibility.
              </p>
            </div>

            <form onSubmit={handleCreateTeam} className="space-y-5">
              <div className={tracks.length > 1 ? "grid gap-3 sm:grid-cols-2" : ""}>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Team Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g., CodeCrafters"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                {tracks.length > 1 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Academic Track
                    </label>
                    <select
                      value={teamTrackId}
                      onChange={(e) => setTeamTrackId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Select Project *
                </label>
                <select
                  value={selectedBankIdeaId || "__custom__"}
                  onChange={(e) => setSelectedBankIdeaId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {bankIdeas.length > 0 && (
                    <optgroup label="Department Project Bank & Approved Ideas">
                      {bankIdeas.map((idea) => (
                        <option key={idea.id} value={idea.id}>
                          {idea.title} ({idea.domainTag})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <option value="__custom__">+ Enter Custom Project Details</option>
                </select>
              </div>

              {selectedBankIdea ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1 dark:border-slate-700 dark:bg-slate-800/60">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <StudioBadge tone="emerald">Selected Project</StudioBadge>
                    <span>{selectedBankIdea.domainTag}</span>
                    {selectedBankIdea.sdgCode && <span className="font-mono">{selectedBankIdea.sdgCode}</span>}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{selectedBankIdea.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {selectedBankIdea.problemStatement || selectedBankIdea.abstract}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-700">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Project Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={teamTitle}
                        onChange={(e) => setTeamTitle(e.target.value)}
                        placeholder="e.g., AI-Based Attendance System"
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Domain Tag
                      </label>
                      <input
                        type="text"
                        value={teamDomain}
                        onChange={(e) => setTeamDomain(e.target.value)}
                        placeholder="e.g., FinTech, IoT, AI/ML"
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Project Description *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={teamAbstract}
                      onChange={(e) => setTeamAbstract(e.target.value)}
                      placeholder="Describe the problem, architecture, and expected outcomes (min 20 chars)..."
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              {/* Your Role & Skills */}
              <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your Role &amp; Skills</h3>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Your Role *
                  </label>
                  <input
                    type="text"
                    required
                    value={creatorRole}
                    onChange={(e) => setCreatorRole(e.target.value)}
                    placeholder="e.g., Backend Developer"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Your Skills *
                  </label>
                  {yourSkills.map((sk, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={sk}
                        onChange={(e) => {
                          const next = [...yourSkills];
                          next[idx] = e.target.value;
                          setYourSkills(next);
                        }}
                        placeholder={`Skill ${idx + 1} (e.g., React, Node.js, Python)`}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (yourSkills.length === 1) setYourSkills([""]);
                          else setYourSkills(yourSkills.filter((_, i) => i !== idx));
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Remove skill"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  <StudioButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setYourSkills([...yourSkills, ""])}
                    className="w-full justify-center"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Skill
                  </StudioButton>
                </div>

                {selectedBankIdea && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Description / Team Note (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={teamNote}
                      onChange={(e) => setTeamNote(e.target.value)}
                      placeholder="Optional note about tech stack or expectations for teammates..."
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>

              {/* Team Visibility */}
              <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Team Visibility</h3>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Publish team for other students to join? *
                  </label>
                  <select
                    value={publishImmediately ? "yes" : "no"}
                    onChange={(e) => setPublishImmediately(e.target.value === "yes")}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="yes">Yes — Open for Joining</option>
                    <option value="no">No — Private (Invite Only)</option>
                  </select>
                </div>

                {publishImmediately && (
                  <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Required Roles
                      </label>
                      {requiredRoles.map((role, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={role}
                            onChange={(e) => {
                              const next = [...requiredRoles];
                              next[idx] = e.target.value;
                              setRequiredRoles(next);
                            }}
                            placeholder={`Required Role ${idx + 1}`}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (requiredRoles.length === 1) setRequiredRoles([""]);
                              else setRequiredRoles(requiredRoles.filter((_, i) => i !== idx));
                            }}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="Remove required role"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      <StudioButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setRequiredRoles([...requiredRoles, ""])}
                        className="w-full justify-center"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Role
                      </StudioButton>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Required Skills
                      </label>
                      {requiredSkills.map((sk, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={sk}
                            onChange={(e) => {
                              const next = [...requiredSkills];
                              next[idx] = e.target.value;
                              setRequiredSkills(next);
                            }}
                            placeholder={`Required Skill ${idx + 1}`}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (requiredSkills.length === 1) setRequiredSkills([""]);
                              else setRequiredSkills(requiredSkills.filter((_, i) => i !== idx));
                            }}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="Remove required skill"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      <StudioButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setRequiredSkills([...requiredSkills, ""])}
                        className="w-full justify-center"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Skill
                      </StudioButton>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <StudioButton
                  type="button"
                  variant="secondary"
                  loading={busy}
                  onClick={() => void submitExploreCreateTeam(false)}
                >
                  Save as Draft
                </StudioButton>
                {publishImmediately && (
                  <StudioButton type="submit" loading={busy}>
                    <CheckCircle2 className="h-4 w-4" /> Publish Team &amp; Open Workspace
                  </StudioButton>
                )}
              </div>
            </form>
          </StudioCard>
        )}
      </div>

      {/* Join Request Drawer */}
      <StudioDrawer
        open={Boolean(joinTargetTeamId)}
        onClose={() => setJoinTargetTeamId(null)}
        title="Request to Join Team"
        subtitle={joinTargetTitle}
      >
        <form onSubmit={handleSendJoinRequest} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Desired Role *
            </label>
            <input
              type="text"
              required
              value={desiredRole}
              onChange={(e) => setDesiredRole(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Message to Team Lead
            </label>
            <textarea
              rows={3}
              value={joinMessage}
              onChange={(e) => setJoinMessage(e.target.value)}
              placeholder="Share your skills and how you can contribute..."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <StudioButton type="button" variant="secondary" onClick={() => setJoinTargetTeamId(null)}>
              Cancel
            </StudioButton>
            <StudioButton type="submit" loading={busy}>
              Send Request
            </StudioButton>
          </div>
        </form>
      </StudioDrawer>

      {/* Propose / Edit Idea Drawer */}
      <StudioDrawer
        open={ideaDrawerOpen}
        onClose={() => {
          setIdeaDrawerOpen(false);
          setEditingIdeaId(null);
        }}
        title={editingIdeaId ? "Edit Project Idea" : "Propose Project Idea"}
        subtitle="Check similarity against existing projects before submitting."
      >
        <form onSubmit={handleSubmitIdea} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Track
            </label>
            <select
              value={ideaTrackId}
              onChange={(e) => setIdeaTrackId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Default Active Track</option>
              {tracks.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Idea Title *
            </label>
            <input
              type="text"
              required
              value={ideaTitle}
              onChange={(e) => setIdeaTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Domain
            </label>
            <input
              type="text"
              value={ideaDomain}
              onChange={(e) => setIdeaDomain(e.target.value)}
              placeholder="AI/ML, Healthcare, FinTech..."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Problem Statement
            </label>
            <textarea
              rows={3}
              value={ideaProblem}
              onChange={(e) => setIdeaProblem(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Proposed Solution
            </label>
            <textarea
              rows={3}
              value={ideaSolution}
              onChange={(e) => setIdeaSolution(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {similarityResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                Highest Similarity: {Math.round(similarityResult.maxSimilarity ?? 0)}%
              </p>
              {(similarityResult.matches || []).slice(0, 3).map((m) => (
                <p key={m.title} className="mt-1 text-slate-600 dark:text-slate-300">
                  • {m.title} ({Math.round(m.similarityScore)}%)
                </p>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-3">
            <StudioButton type="button" variant="secondary" size="sm" onClick={handleCheckSimilarity}>
              Check Similarity
            </StudioButton>
            <div className="flex items-center gap-2">
              <StudioButton type="button" variant="ghost" onClick={() => setIdeaDrawerOpen(false)}>
                Cancel
              </StudioButton>
              <StudioButton type="submit" loading={busy}>
                Submit Idea
              </StudioButton>
            </div>
          </div>
        </form>
      </StudioDrawer>
    </StudioShell>
  );
}
