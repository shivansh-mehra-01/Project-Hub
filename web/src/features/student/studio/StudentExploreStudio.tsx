"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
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
  Check,
  X,
  Target,
  Code2,
  GraduationCap,
  ExternalLink,
  Cpu,
  User,
  ArrowRight,
  Monitor,
  Leaf,
  Cloud,
  BarChart3,
  Droplets,
  Shield,
  Scan,
  Building2,
  Database,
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
import { JoinRequestProfileModal } from "./JoinRequestProfileModal";
import type { ProjectIdeaItemDto, TeamJoinRequestDto } from "@/lib/api/types";

function getDomainIcon(domain?: string) {
  const d = (domain || "").toLowerCase();
  if (d.includes("vision") || d.includes("image")) return Scan;
  if (d.includes("agri")) return Leaf;
  if (d.includes("fin") || d.includes("credit")) return Database;
  if (d.includes("cloud")) return Cloud;
  if (d.includes("data")) return BarChart3;
  if (d.includes("cyber")) return Shield;
  if (d.includes("other") || d.includes("inter")) return Building2;
  if (d.includes("water")) return Droplets;
  return Monitor;
}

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
  const [selectedApplicant, setSelectedApplicant] = useState<TeamJoinRequestDto | null>(null);
  const [selectedIdea, setSelectedIdea] = useState<ProjectIdeaItemDto | null>(null);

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

  const rosterQuery = useQuery({
    queryKey: ["student", "team-roster"],
    queryFn: () => studentApi.getCurrentTeamRoster(),
    enabled: tab === "teams" && Boolean(dashboardQuery.data?.activeProject),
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

  const handleRespondIncomingRequest = async (requestId: string, accept: boolean) => {
    setBusy(true);
    try {
      if (accept) {
        await studentApi.acceptJoinRequest(requestId);
        showToast("Student added to your team!", "success");
      } else {
        await studentApi.rejectJoinRequest(requestId);
        showToast("Join request declined.", "info");
      }
      queryClient.invalidateQueries({ queryKey: ["student"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by title, skill, or domain..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:border-[#047857] focus:bg-white focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>
              {tracks.length > 1 && (
                <select
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  aria-label="Filter by academic track"
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#047857] focus:bg-white"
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
            {tab === "teams" && (
              <StudioBadge tone="emerald">
                {(teamsQuery.data || []).length} Open Team{(teamsQuery.data || []).length === 1 ? "" : "s"}
              </StudioBadge>
            )}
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
            {rosterQuery.data?.isCallerLead &&
              (rosterQuery.data.incomingJoinRequests || []).filter((r) => r.status === "Pending").length > 0 && (
                <StudioCard className="space-y-3 border-emerald-200/80 bg-emerald-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[#047857]">
                      Incoming Join Requests for Your Team ({rosterQuery.data.teamCode})
                    </h2>
                    <StudioBadge tone="emerald">
                      {(rosterQuery.data.incomingJoinRequests || []).filter((r) => r.status === "Pending").length} Pending
                    </StudioBadge>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(rosterQuery.data.incomingJoinRequests || [])
                      .filter((r) => r.status === "Pending")
                      .map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs"
                        >
                          <div>
                            <button
                              type="button"
                              onClick={() => setSelectedApplicant(req)}
                              className="text-left text-xs font-semibold text-slate-900 underline-offset-2 hover:text-[#047857] hover:underline"
                            >
                              {req.studentName} ({req.studentUsn})
                            </button>
                            <p className="text-[11px] text-slate-500">
                              Role: {req.desiredRole}
                              {req.message ? ` • "${req.message}"` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <StudioButton
                              size="sm"
                              loading={busy}
                              onClick={() => handleRespondIncomingRequest(req.id, true)}
                            >
                              <Check className="h-3.5 w-3.5" /> Accept
                            </StudioButton>
                            <StudioButton
                              size="sm"
                              variant="secondary"
                              loading={busy}
                              onClick={() => handleRespondIncomingRequest(req.id, false)}
                            >
                              <X className="h-3.5 w-3.5" /> Decline
                            </StudioButton>
                          </div>
                        </div>
                      ))}
                  </div>
                </StudioCard>
              )}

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
              <div className="grid gap-5 rounded-2xl border border-slate-200/80 bg-[#F1F5F9] p-4 md:grid-cols-2">
                {(teamsQuery.data || []).map((t) => {
                  const isMyTeam = Boolean(
                    dashboard?.activeProject?.teamId === t.teamId ||
                    dashboard?.activeProject?.teamCode === t.teamCode
                  );
                  const pendingForMyTeam = isMyTeam
                    ? (rosterQuery.data?.incomingJoinRequests || []).filter((r) => r.status === "Pending").length
                    : 0;
                  const rawAbs = t.abstract?.trim() || "";
                  const psMatch = rawAbs.match(/Problem Statement:\s*([\s\S]*?)(?=\n\s*Proposed Solution:|$)/i);
                  const solMatch = rawAbs.match(/Proposed Solution:\s*([\s\S]*)/i);

                  return (
                  <div
                    key={t.teamId}
                    className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="space-y-3.5">
                      {/* Header: Icon + Badges + Title + Slots */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                            <Cpu className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StudioBadge tone="emerald">{t.teamCode}</StudioBadge>
                              {isMyTeam && <StudioBadge tone="emerald">Your Team</StudioBadge>}
                              {pendingForMyTeam > 0 && (
                                <StudioBadge tone="amber">{pendingForMyTeam} Request(s)</StudioBadge>
                              )}
                            </div>
                            <h3 className="mt-1.5 text-sm font-bold leading-snug text-[#0F172A]">
                              {t.title}
                            </h3>
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#047857]">
                          <Users className="h-3.5 w-3.5" />
                          {t.availableSlots} slot{t.availableSlots === 1 ? "" : "s"} left
                        </span>
                      </div>

                      {/* Structured Problem Statement & Proposed Solution */}
                      {psMatch || solMatch ? (
                        <div className="space-y-2">
                          {psMatch?.[1]?.trim() && (
                            <div className="flex items-start gap-2 text-xs leading-relaxed text-[#475569]">
                              <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#047857]" />
                              <p className="line-clamp-2">
                                <strong className="text-[#047857]">Problem Statement:</strong>{" "}
                                {psMatch[1].trim()}
                              </p>
                            </div>
                          )}
                          {solMatch?.[1]?.trim() && (
                            <div className="flex items-start gap-2 text-xs leading-relaxed text-[#475569]">
                              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#047857]" />
                              <p className="line-clamp-2">
                                <strong className="text-[#047857]">Proposed Solution:</strong>{" "}
                                {solMatch[1].trim()}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="line-clamp-3 text-xs leading-relaxed text-[#475569]">
                          {rawAbs}
                        </p>
                      )}

                      {/* Skills / Domain */}
                      {(t.domainTag || (t.requiredSkills && t.requiredSkills.length > 0)) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {t.domainTag && <StudioBadge tone="sky">{t.domainTag}</StudioBadge>}
                          {(t.requiredSkills || []).slice(0, 4).map((sk) => (
                            <span
                              key={sk}
                              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                            >
                              <Code2 className="h-3 w-3 text-slate-500" />
                              {sk}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#64748B]">
                        <span className="inline-flex items-center gap-1.5">
                          <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                          {t.academicTrackName}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {t.currentMemberCount} / {t.maxTeamSize} Members
                        </span>
                      </div>

                      {isMyTeam ? (
                        <StudioButton
                          size="sm"
                          onClick={() => router.push("/student")}
                        >
                          Manage in Workspace <ExternalLink className="h-3.5 w-3.5" />
                        </StudioButton>
                      ) : t.myJoinRequestStatus === "Pending" ? (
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
                  </div>
                  );
                })}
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
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Approved &amp; Faculty Ideas
                    </h2>
                    <StudioBadge tone="emerald">
                      {(ideasQuery.data?.existingIdeas || []).length} Available
                    </StudioBadge>
                  </div>
                  {(ideasQuery.data?.existingIdeas || []).length === 0 ? (
                    <StudioEmptyState
                      icon={<Lightbulb className="h-5 w-5" />}
                      title="No project ideas in bank"
                      description="Propose your own project idea for coordinator approval."
                    />
                  ) : (
                    <div className="grid gap-4 rounded-2xl border border-slate-200/80 bg-[#F1F5F9] p-4 md:grid-cols-2 lg:grid-cols-3">
                      {(ideasQuery.data?.existingIdeas || [])
                        .filter((idea) => {
                          if (!search.trim()) return true;
                          const q = search.trim().toLowerCase();
                          return (
                            idea.title.toLowerCase().includes(q) ||
                            (idea.domainTag || "").toLowerCase().includes(q) ||
                            (idea.problemStatement || idea.abstract || "").toLowerCase().includes(q)
                          );
                        })
                        .map((idea) => {
                          const DomainIcon = getDomainIcon(idea.domainTag);
                          const excerpt =
                            idea.problemStatement ||
                            (idea.abstract || "").replace(/^Problem Statement:\s*/i, "");
                          return (
                            <div
                              key={idea.id}
                              className="flex flex-col justify-between space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                            >
                              <div className="space-y-3">
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex min-w-0 items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                                      <DomainIcon className="h-5 w-5" />
                                    </div>
                                    <div className="min-w-0">
                                      <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#047857]">
                                        {idea.domainTag || "Research"}
                                      </span>
                                      <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-[#0F172A]">
                                        {idea.title}
                                      </h3>
                                    </div>
                                  </div>
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-0.5 text-[10px] font-semibold text-[#047857]">
                                    ✓ {idea.status}
                                  </span>
                                </div>

                                <p className="line-clamp-2 text-xs leading-relaxed text-[#475569]">
                                  <strong className="text-[#0F172A]">Problem Statement:</strong>{" "}
                                  {excerpt}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                                  <span className="inline-flex items-center gap-1">
                                    <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                                    {idea.trackName}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <User className="h-3.5 w-3.5 text-slate-400" />
                                    By {idea.submittedByName}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setSelectedIdea(idea)}
                                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-[#0F172A] transition-colors hover:border-[#047857] hover:bg-[#047857] hover:text-white"
                                >
                                  View Details <ArrowRight className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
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
          <StudioCard className="mx-auto max-w-5xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-[#0F172A]">Create Team</h2>
                <p className="mt-0.5 text-sm text-[#64748B]">
                  Pick a project, add your role &amp; skills, and choose who can join your team.
                </p>
              </div>
              <StudioBadge tone={publishImmediately ? "emerald" : "neutral"}>
                {publishImmediately ? "Open Team" : "Private Draft"}
              </StudioBadge>
            </div>

            <form onSubmit={handleCreateTeam} className="grid gap-7 lg:grid-cols-12">
              {/* Left 7 Columns: Step 1 & Step 2 */}
              <div className="space-y-6 lg:col-span-7">
                {/* Step 1: Project & Team Identity */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-xs font-bold text-[#047857]">
                      1
                    </span>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Project &amp; Team Identity
                    </h3>
                  </div>

                <div className={tracks.length > 1 ? "grid gap-4 sm:grid-cols-2" : ""}>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                      Team Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="e.g., CodeCrafters"
                      className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                  {tracks.length > 1 && (
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                        Academic Track
                      </label>
                      <select
                        value={teamTrackId}
                        onChange={(e) => setTeamTrackId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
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
                  <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                    Select Project <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedBankIdeaId || "__custom__"}
                    onChange={(e) => setSelectedBankIdeaId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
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
                  <div className="space-y-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <StudioBadge tone="emerald">Selected Project</StudioBadge>
                      <span className="font-medium text-[#047857]">{selectedBankIdea.domainTag}</span>
                      {selectedBankIdea.sdgCode && (
                        <StudioBadge tone="sky">{selectedBankIdea.sdgCode}</StudioBadge>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-[#0F172A]">{selectedBankIdea.title}</p>
                    <p className="line-clamp-3 text-[13px] leading-relaxed text-[#475569]">
                      {selectedBankIdea.problemStatement || selectedBankIdea.abstract}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                          Project Title <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={teamTitle}
                          onChange={(e) => setTeamTitle(e.target.value)}
                          placeholder="e.g., AI-Based Attendance System"
                          className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                          Domain Tag
                        </label>
                        <input
                          type="text"
                          value={teamDomain}
                          onChange={(e) => setTeamDomain(e.target.value)}
                          placeholder="e.g., FinTech, IoT, AI/ML"
                          className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                        Project Description <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={teamAbstract}
                        onChange={(e) => setTeamAbstract(e.target.value)}
                        placeholder="Describe the problem, architecture, and expected outcomes (min 20 chars)..."
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                      />
                    </div>
                  </div>
                )}
                </div>

                {/* Step 2: Your Role & Skills */}
                <div className="space-y-4 border-t border-slate-100 pt-5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-xs font-bold text-[#047857]">
                      2
                    </span>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Your Role &amp; Skills
                    </h3>
                  </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                    Your Role <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={creatorRole}
                    onChange={(e) => setCreatorRole(e.target.value)}
                    placeholder="e.g., Backend Developer"
                    className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[13px] font-semibold text-slate-800">
                      Your Skills <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setYourSkills([...yourSkills, ""])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Skill
                    </button>
                  </div>
                  <div className={yourSkills.length > 1 ? "grid gap-2.5 sm:grid-cols-2" : "space-y-2"}>
                    {yourSkills.map((sk, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={sk}
                          onChange={(e) => {
                            const next = [...yourSkills];
                            next[idx] = e.target.value;
                            setYourSkills(next);
                          }}
                          placeholder={`Skill ${idx + 1} (e.g., React)`}
                          className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (yourSkills.length === 1) setYourSkills([""]);
                            else setYourSkills(yourSkills.filter((_, i) => i !== idx));
                          }}
                          className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Remove skill"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedBankIdea && (
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                      Description / Team Note <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={teamNote}
                      onChange={(e) => setTeamNote(e.target.value)}
                      placeholder="Optional note about tech stack or expectations for teammates..."
                      className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                )}
                </div>
              </div>

              {/* Right 5 Columns: Step 3 (Team Visibility) + Launch Summary & Actions */}
              <div className="space-y-6 lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-7">
                {/* Step 3: Team Visibility */}
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-xs font-bold text-[#047857]">
                      3
                    </span>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Team Visibility
                    </h3>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPublishImmediately(true)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        publishImmediately
                          ? "border-[#047857] bg-emerald-50/60 ring-1 ring-[#047857]/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-[13px] font-semibold text-[#0F172A]">Open for Joining</p>
                      <p className="mt-1 text-xs leading-snug text-[#64748B]">
                        Listed in Open Teams so classmates can request to join.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishImmediately(false)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        !publishImmediately
                          ? "border-[#047857] bg-emerald-50/60 ring-1 ring-[#047857]/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-[13px] font-semibold text-[#0F172A]">Private (Invite Only)</p>
                      <p className="mt-1 text-xs leading-snug text-[#64748B]">
                        Hidden from Open Teams. Invite members by name or USN.
                      </p>
                    </button>
                  </div>

                  {publishImmediately && (
                    <div className="space-y-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-[13px] font-semibold text-slate-800">
                            Required Roles
                          </label>
                          <button
                            type="button"
                            onClick={() => setRequiredRoles([...requiredRoles, ""])}
                            className="text-xs font-semibold text-[#047857] hover:underline"
                          >
                            + Add Role
                          </button>
                        </div>
                        {requiredRoles.map((role, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={role}
                              onChange={(e) => {
                                const next = [...requiredRoles];
                                next[idx] = e.target.value;
                                setRequiredRoles(next);
                              }}
                              placeholder={`Role ${idx + 1} (e.g., UI/UX Designer)`}
                              className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (requiredRoles.length === 1) setRequiredRoles([""]);
                                else setRequiredRoles(requiredRoles.filter((_, i) => i !== idx));
                              }}
                              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label="Remove required role"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-[13px] font-semibold text-slate-800">
                            Required Skills
                          </label>
                          <button
                            type="button"
                            onClick={() => setRequiredSkills([...requiredSkills, ""])}
                            className="text-xs font-semibold text-[#047857] hover:underline"
                          >
                            + Add Skill
                          </button>
                        </div>
                        {requiredSkills.map((sk, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={sk}
                              onChange={(e) => {
                                const next = [...requiredSkills];
                                next[idx] = e.target.value;
                                setRequiredSkills(next);
                              }}
                              placeholder={`Skill ${idx + 1} (e.g., Python, React)`}
                              className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (requiredSkills.length === 1) setRequiredSkills([""]);
                                else setRequiredSkills(requiredSkills.filter((_, i) => i !== idx));
                              }}
                              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label="Remove required skill"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Launch Summary */}
                <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">Launch Summary</h3>
                    <p className="text-xs text-[#64748B]">Live preview before creating team</p>
                  </div>

                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 text-sm">
                  <div>
                    <span className="text-xs font-medium text-slate-500">
                      Team Name
                    </span>
                    <p className="mt-0.5 font-semibold text-[#0F172A]">
                      {teamName.trim() || "Untitled Team"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-slate-500">
                      Project
                    </span>
                    <p className="mt-0.5 font-semibold text-[#0F172A]">
                      {selectedBankIdea?.title || teamTitle.trim() || "Select or enter a project"}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-slate-500">
                      Your Role &amp; Skills
                    </span>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {creatorRole.trim() || "Team Lead"}
                    </p>
                    {yourSkills.some((s) => s.trim()) && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {yourSkills
                          .filter((s) => s.trim())
                          .map((s, i) => (
                            <StudioBadge key={i} tone="emerald">
                              {s.trim()}
                            </StudioBadge>
                          ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  {publishImmediately && (
                    <StudioButton type="submit" loading={busy} className="w-full justify-center">
                      <CheckCircle2 className="h-4 w-4" /> Publish Team &amp; Open Workspace
                    </StudioButton>
                  )}
                  <StudioButton
                    type="button"
                    variant={publishImmediately ? "secondary" : "primary"}
                    loading={busy}
                    onClick={() => void submitExploreCreateTeam(false)}
                    className="w-full justify-center"
                  >
                    Save as Draft
                  </StudioButton>
                  </div>
                </div>
              </div>
            </form>
          </StudioCard>
        )}
      </div>

      {/* Join Request Modal */}
      {joinTargetTeamId &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
            onClick={() => setJoinTargetTeamId(null)}
          >
            <div
              className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      Request to Join Team
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[#64748B]">
                      {joinTargetTitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinTargetTeamId(null)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSendJoinRequest}>
                <div className="space-y-5 p-6">
                  {/* Team Context Strip */}
                  {(() => {
                    const targetTeam = (teamsQuery.data || []).find((t) => t.teamId === joinTargetTeamId);
                    if (!targetTeam) return null;
                    return (
                      <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <StudioBadge tone="emerald">{targetTeam.teamCode}</StudioBadge>
                            {targetTeam.teamName && (
                              <span className="text-xs font-semibold text-[#0F172A]">
                                {targetTeam.teamName}
                              </span>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                            <Users className="h-3 w-3" />
                            {targetTeam.availableSlots} slot{targetTeam.availableSlots === 1 ? "" : "s"} left
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                            {targetTeam.academicTrackName}
                          </span>
                          <span>
                            {targetTeam.currentMemberCount} / {targetTeam.maxTeamSize} Members
                          </span>
                        </div>
                        {targetTeam.requiredSkills && targetTeam.requiredSkills.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-[11px] font-medium text-slate-500">
                              Needed skills:
                            </span>
                            {targetTeam.requiredSkills.slice(0, 5).map((sk) => (
                              <span
                                key={sk}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                              >
                                {sk}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Desired Role */}
                  <div className="space-y-2">
                    <label className="block text-[13px] font-semibold text-slate-800">
                      Desired Role <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "Full-Stack Developer",
                        "Backend Developer",
                        "Frontend / UI",
                        "ML / Data",
                        "QA & Docs",
                      ].map((roleOption) => {
                        const active = desiredRole.trim().toLowerCase() === roleOption.toLowerCase();
                        return (
                          <button
                            key={roleOption}
                            type="button"
                            onClick={() => setDesiredRole(roleOption)}
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                              active
                                ? "border-[#047857] bg-emerald-50 text-[#047857]"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            {roleOption}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      required
                      value={desiredRole}
                      onChange={(e) => setDesiredRole(e.target.value)}
                      placeholder="e.g., Full-Stack Developer"
                      className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>

                  {/* Message to Team Lead */}
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                      Message to Team Lead{" "}
                      <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <textarea
                      rows={3}
                      value={joinMessage}
                      onChange={(e) => setJoinMessage(e.target.value)}
                      placeholder="Mention your tech stack, past projects, or how you can contribute..."
                      className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-[#F8FAFC] px-6 py-3.5">
                  <StudioButton
                    type="button"
                    variant="secondary"
                    onClick={() => setJoinTargetTeamId(null)}
                  >
                    Cancel
                  </StudioButton>
                  <StudioButton type="submit" loading={busy}>
                    <Send className="h-3.5 w-3.5" /> Send Join Request
                  </StudioButton>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Propose / Edit Idea Modal */}
      {ideaDrawerOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
            onClick={() => {
              setIdeaDrawerOpen(false);
              setEditingIdeaId(null);
            }}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-[#F8FAFC] px-6 py-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                    <Lightbulb className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      {editingIdeaId ? "Edit Project Idea" : "Propose Project Idea"}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Describe your problem &amp; solution, and check similarity against existing projects before submitting.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIdeaDrawerOpen(false);
                    setEditingIdeaId(null);
                  }}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitIdea} className="flex min-h-0 flex-1 flex-col">
                <div className="space-y-4 overflow-y-auto p-6">
                  {/* Idea Title */}
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                      Idea Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={ideaTitle}
                      onChange={(e) => setIdeaTitle(e.target.value)}
                      placeholder="e.g., Smart Campus Energy & Solar Load Optimizer"
                      className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                    />
                  </div>

                  {/* Track & Domain */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                        Academic Track
                      </label>
                      <select
                        value={ideaTrackId}
                        onChange={(e) => setIdeaTrackId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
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
                      <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                        Domain
                      </label>
                      <input
                        type="text"
                        value={ideaDomain}
                        onChange={(e) => setIdeaDomain(e.target.value)}
                        placeholder="e.g., AI/ML, Healthcare, FinTech"
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                      />
                    </div>
                  </div>

                  {/* Quick Domain Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-medium text-slate-500">Quick domain:</span>
                    {["AI / ML", "FinTech", "Smart Agriculture", "Healthcare", "Cloud & DevOps", "IoT"].map(
                      (dom) => {
                        const active = ideaDomain.trim().toLowerCase() === dom.toLowerCase();
                        return (
                          <button
                            key={dom}
                            type="button"
                            onClick={() => setIdeaDomain(dom)}
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                              active
                                ? "border-[#047857] bg-emerald-50 text-[#047857]"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            {dom}
                          </button>
                        );
                      }
                    )}
                  </div>

                  {/* Problem Statement & Proposed Solution */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                        Problem Statement
                      </label>
                      <textarea
                        rows={4}
                        value={ideaProblem}
                        onChange={(e) => setIdeaProblem(e.target.value)}
                        placeholder="What real-world problem does this solve and who faces it?"
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-slate-800">
                        Proposed Solution
                      </label>
                      <textarea
                        rows={4}
                        value={ideaSolution}
                        onChange={(e) => setIdeaSolution(e.target.value)}
                        placeholder="How will your system solve it (architecture, tech stack, outcome)?"
                        className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                      />
                    </div>
                  </div>

                  {/* Similarity Check Result */}
                  {similarityResult && (
                    <div
                      className={`rounded-xl border p-3.5 text-xs ${
                        (similarityResult.maxSimilarity ?? 0) >= 60
                          ? "border-amber-200 bg-amber-50/70"
                          : "border-emerald-200 bg-emerald-50/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">
                          Similarity Check Result
                        </span>
                        <StudioBadge
                          tone={(similarityResult.maxSimilarity ?? 0) >= 60 ? "amber" : "emerald"}
                        >
                          {Math.round(similarityResult.maxSimilarity ?? 0)}% Highest Match
                        </StudioBadge>
                      </div>
                      {(similarityResult.matches || []).length > 0 && (
                        <div className="mt-2 space-y-1">
                          {(similarityResult.matches || []).slice(0, 3).map((m) => (
                            <p key={m.title} className="text-slate-700">
                              • {m.title} <span className="font-semibold">({Math.round(m.similarityScore)}%)</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 bg-[#F8FAFC] px-6 py-3.5">
                  <StudioButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCheckSimilarity}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#047857]" /> Check Similarity
                  </StudioButton>
                  <div className="flex items-center gap-2">
                    <StudioButton
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setIdeaDrawerOpen(false);
                        setEditingIdeaId(null);
                      }}
                    >
                      Cancel
                    </StudioButton>
                    <StudioButton type="submit" loading={busy}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {editingIdeaId ? "Save Changes" : "Submit Idea"}
                    </StudioButton>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      <JoinRequestProfileModal
        request={selectedApplicant}
        busy={busy}
        onClose={() => setSelectedApplicant(null)}
        onRespond={async (id, accept) => {
          await handleRespondIncomingRequest(id, accept);
          setSelectedApplicant(null);
        }}
      />

      {/* Idea Details Modal */}
      {selectedIdea &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
            onClick={() => setSelectedIdea(null)}
          >
            <div
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-emerald-50/50 px-6 py-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StudioBadge tone="emerald">{selectedIdea.domainTag || "Research"}</StudioBadge>
                    {selectedIdea.sdgCode && <StudioBadge tone="sky">{selectedIdea.sdgCode}</StudioBadge>}
                    <StudioBadge tone="emerald">✓ {selectedIdea.status}</StudioBadge>
                  </div>
                  <h3 className="text-base font-bold text-[#0F172A]">{selectedIdea.title}</h3>
                </div>
                <button
                  type="button"
                  aria-label="Close details"
                  onClick={() => setSelectedIdea(null)}
                  className="rounded-full p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-3 p-6 text-xs leading-relaxed text-[#334155]">
                {selectedIdea.problemStatement ? (
                  <>
                    <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3.5">
                      <p className="font-semibold text-[#047857]">Problem Statement</p>
                      <p className="mt-1">{selectedIdea.problemStatement}</p>
                    </div>
                    {selectedIdea.proposedSolution && (
                      <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3.5">
                        <p className="font-semibold text-[#047857]">Proposed Solution</p>
                        <p className="mt-1">{selectedIdea.proposedSolution}</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3.5">
                    <p>{selectedIdea.abstract}</p>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-[#64748B]">
                  <span>{selectedIdea.trackName} • By {selectedIdea.submittedByName}</span>
                  {!dashboard?.activeProject && (
                    <StudioButton
                      size="sm"
                      onClick={() => {
                        setSelectedBankIdeaId(selectedIdea.id);
                        if (selectedIdea.academicTrackId) setTeamTrackId(selectedIdea.academicTrackId);
                        setSelectedIdea(null);
                        setTab("create");
                      }}
                    >
                      Start Team with This Idea <ArrowRight className="h-3.5 w-3.5" />
                    </StudioButton>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </StudioShell>
  );
}
