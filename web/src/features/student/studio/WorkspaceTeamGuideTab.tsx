"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  UserPlus,
  Send,
  Check,
  X,
  Lock,
  Globe,
  ShieldCheck,
  GraduationCap,
  LogOut,
  Trash2,
  Edit3,
  Crown,
  Mail,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import { showToast } from "@/lib/toast";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioDrawer,
  StudioErrorBanner,
  StudioSkeleton,
  formatShortDate,
  statusToTone,
} from "./StudioPrimitives";
import { JoinRequestProfileModal } from "./JoinRequestProfileModal";
import type { TeamJoinRequestDto } from "@/lib/api/types";

function getInitials(name?: string | null): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function WorkspaceTeamGuideTab({ onRefreshAll }: { onRefreshAll: () => void }) {
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [editTeamOpen, setEditTeamOpen] = useState(false);
  const [teamTitleInput, setTeamTitleInput] = useState("");
  const [teamAbstractInput, setTeamAbstractInput] = useState("");
  const [teamDomainInput, setTeamDomainInput] = useState("");
  const [teamSkillsInput, setTeamSkillsInput] = useState("");
  const [peerSearch, setPeerSearch] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [selectedGuideId, setSelectedGuideId] = useState("");
  const [guideRemarks, setGuideRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [invitingPeerId, setInvitingPeerId] = useState<string | null>(null);
  const [selectedApplicant, setSelectedApplicant] = useState<TeamJoinRequestDto | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const rosterQuery = useQuery({
    queryKey: ["student", "team-roster"],
    queryFn: () => studentApi.getCurrentTeamRoster(),
  });

  const guidePrefQuery = useQuery({
    queryKey: ["student", "guide-preference"],
    queryFn: () => studentApi.getGuidePreference(),
  });

  const guidesQuery = useQuery({
    queryKey: ["student", "faculty-guides"],
    queryFn: () => studentApi.getFacultyGuides(),
    enabled: guideOpen,
  });

  const peersQuery = useQuery({
    queryKey: ["student", "eligible-peers", peerSearch],
    queryFn: () => studentApi.getEligiblePeers(peerSearch || undefined),
    enabled: inviteOpen,
  });

  const invalidateTeam = () => {
    queryClient.invalidateQueries({ queryKey: ["student", "team-roster"] });
    queryClient.invalidateQueries({ queryKey: ["student", "guide-preference"] });
    onRefreshAll();
  };

  const roster = rosterQuery.data;
  const guidePref = guidePrefQuery.data;

  const handlePublishTeam = async () => {
    setBusy(true);
    try {
      await studentApi.publishCurrentTeam();
      showToast("Team published to Explore directory.", "success");
      invalidateTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not publish team.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitForApproval = async () => {
    setBusy(true);
    try {
      const res = await studentApi.submitTeamForApproval({});
      showToast(res.message || "Team submitted for approval.", "success");
      invalidateTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not submit team.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRequest = async (requestId: string, accept: boolean) => {
    setBusy(true);
    try {
      if (accept) {
        await studentApi.acceptJoinRequest(requestId);
        showToast("Join request accepted.", "success");
      } else {
        await studentApi.rejectJoinRequest(requestId);
        showToast("Join request declined.", "info");
      }
      invalidateTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleInvitePeer = async (inviteeStudentId: string) => {
    setInvitingPeerId(inviteeStudentId);
    try {
      await studentApi.sendTeamInvitation({
        inviteeStudentId,
        message: inviteMessage.trim() || undefined,
      });
      showToast("Invitation sent.", "success");
      setInviteMessage("");
      queryClient.invalidateQueries({ queryKey: ["student", "eligible-peers"] });
      invalidateTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send invitation.", "error");
    } finally {
      setInvitingPeerId(null);
    }
  };

  const handleCancelInvite = async (inviteId: string) => {
    setBusy(true);
    try {
      await studentApi.cancelInvitation(inviteId);
      showToast("Invitation cancelled.", "info");
      invalidateTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel invitation.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberId: string, memberName: string) => {
    setConfirmAction({
      title: `Remove ${memberName}?`,
      description: `This will remove ${memberName} from your current project team.`,
      confirmLabel: "Remove Member",
      danger: true,
      onConfirm: async () => {
        setBusy(true);
        try {
          await studentApi.removeMember(memberId);
          showToast("Member removed.", "info");
          invalidateTeam();
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Could not remove member.", "error");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleLeaveTeam = async () => {
    setConfirmAction({
      title: "Leave this team?",
      description: "You will be removed from this project team and lose access to its workspace.",
      confirmLabel: "Leave Team",
      danger: true,
      onConfirm: async () => {
        setBusy(true);
        try {
          await studentApi.leaveTeam();
          showToast("Left team.", "info");
          invalidateTeam();
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Could not leave team.", "error");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleTransferLead = async (targetStudentId: string, name: string) => {
    setConfirmAction({
      title: `Transfer Team Lead to ${name}?`,
      description: `${name} will become the new Team Lead and take over team management permissions.`,
      confirmLabel: "Transfer Lead",
      onConfirm: async () => {
        setBusy(true);
        try {
          await studentApi.transferLeadership({ targetStudentId });
          showToast(`Transferred Team Lead to ${name}.`, "success");
          invalidateTeam();
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Could not transfer leadership.", "error");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleSaveTeamDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await studentApi.updateCurrentTeamDetails({
        title: teamTitleInput.trim() || undefined,
        abstract: teamAbstractInput.trim() || undefined,
        domainTag: teamDomainInput.trim() || undefined,
        requiredSkillsCsv: teamSkillsInput.trim() || undefined,
      });
      showToast("Team details updated.", "success");
      setEditTeamOpen(false);
      invalidateTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update team details.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitGuidePreference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuideId) {
      showToast("Select a faculty guide first.", "warning");
      return;
    }
    setBusy(true);
    try {
      await studentApi.submitGuidePreference({
        guideUserId: selectedGuideId,
        remarks: guideRemarks.trim() || undefined,
      });
      showToast("Guide preference submitted.", "success");
      setGuideOpen(false);
      invalidateTeam();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not submit preference.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (rosterQuery.isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <StudioSkeleton className="h-56" />
        <StudioSkeleton className="h-56" />
      </div>
    );
  }

  if (rosterQuery.isError) {
    return (
      <StudioErrorBanner
        message="Unable to load your team roster right now."
        onRetry={() => rosterQuery.refetch()}
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Left 2 Columns: Roster + Requests + Invitations */}
      <div className="space-y-6 lg:col-span-2">
        <StudioCard className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Team Roster ({roster?.currentMemberCount ?? 0}/{roster?.maxTeamSize ?? 4})
                  </h3>
                  {roster?.teamCode && <StudioBadge tone="indigo">{roster.teamCode}</StudioBadge>}
                  {roster?.isRosterLocked ? (
                    <StudioBadge tone="emerald" className="whitespace-nowrap">
                      <Lock className="mr-1 inline h-3 w-3" />
                      Locked
                    </StudioBadge>
                  ) : roster?.isPublished ? (
                    <StudioBadge tone="sky" className="whitespace-nowrap">
                      <Globe className="mr-1 inline h-3 w-3" />
                      Published
                    </StudioBadge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Min {roster?.minTeamSize ?? 1} • Max {roster?.maxTeamSize ?? 4} members
                  {roster &&
                  roster.status === "Draft" &&
                  roster.currentMemberCount < roster.minTeamSize
                    ? ` • Need ${roster.minTeamSize - roster.currentMemberCount} more to submit`
                    : ""}
                </p>
              {roster &&
                ((roster.incomingJoinRequests?.filter((r) => r.status === "Pending").length ?? 0) > 0 ||
                  (roster.pendingInvitations?.filter((i) => i.status === "Pending").length ?? 0) > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {(roster.incomingJoinRequests?.filter((r) => r.status === "Pending").length ?? 0) > 0 && (
                      <StudioBadge tone="amber">
                        {roster.incomingJoinRequests!.filter((r) => r.status === "Pending").length} Join Request(s)
                      </StudioBadge>
                    )}
                    {(roster.pendingInvitations?.filter((i) => i.status === "Pending").length ?? 0) > 0 && (
                      <StudioBadge tone="sky">
                        {roster.pendingInvitations!.filter((i) => i.status === "Pending").length} Sent Invite(s)
                      </StudioBadge>
                    )}
                  </div>
                )}
            </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {roster?.isCallerLead && !roster.isRosterLocked && (
                <>
                  <StudioButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setTeamTitleInput(roster.title || "");
                      setTeamAbstractInput(roster.abstract || "");
                      setTeamDomainInput(roster.domainTag || "");
                      setTeamSkillsInput((roster.requiredSkills || []).join(", "));
                      setEditTeamOpen(true);
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit Details
                  </StudioButton>
                  <StudioButton size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
                    <UserPlus className="h-3.5 w-3.5" /> Invite Peer
                  </StudioButton>
                  {!roster.isPublished && roster.status === "Draft" && (
                    <StudioButton
                      size="sm"
                      variant="secondary"
                      loading={busy}
                      onClick={handlePublishTeam}
                    >
                      <Globe className="h-3.5 w-3.5" /> Publish Team
                    </StudioButton>
                  )}
                  {(roster.status === "Draft" ||
                    roster.status === "Returned" ||
                    roster.status === "RevisionRequested" ||
                    roster.status === "Rejected") && (
                    <StudioButton
                      size="sm"
                      loading={busy}
                      disabled={
                        roster.currentMemberCount < roster.minTeamSize ||
                        roster.currentMemberCount > roster.maxTeamSize
                      }
                      title={
                        roster.currentMemberCount < roster.minTeamSize
                          ? `Need at least ${roster.minTeamSize} members before submitting`
                          : undefined
                      }
                      onClick={handleSubmitForApproval}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />{" "}
                      {roster.status === "Draft" ? "Submit for Approval" : "Resubmit for Approval"}
                    </StudioButton>
                  )}
                </>
              )}
              {roster?.isCallerLead &&
                !roster?.isRosterLocked &&
                roster.status === "Draft" &&
                (roster.members?.length ?? 0) <= 1 && (
                  <StudioButton size="sm" variant="danger" loading={busy} onClick={handleLeaveTeam}>
                    <LogOut className="h-3.5 w-3.5" /> Disband Draft Team
                  </StudioButton>
                )}
              {!roster?.isCallerLead && !roster?.isRosterLocked && (
                <StudioButton size="sm" variant="danger" loading={busy} onClick={handleLeaveTeam}>
                  <LogOut className="h-3.5 w-3.5" /> Leave Team
                </StudioButton>
              )}
            </div>
          </div>

          {roster &&
            roster.status === "Draft" &&
            roster.currentMemberCount < roster.minTeamSize &&
            !roster.isPublished && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
                Invite peers directly or click <strong>Publish Team</strong> so classmates can send join requests.
              </div>
            )}

          <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
            {roster?.isCallerLead ? (
              <span>
                <strong className="text-slate-800">Team Lead Permissions:</strong> You can edit project details, invite/remove members, approve join requests, request a guide, submit for approval, and create/assign sprint tasks.
              </span>
            ) : (
              <span>
                <strong className="text-slate-800">Member Permissions:</strong> You can submit deliverables &amp; weekly logs, update your task status, and collaborate in Team Chat. Roster, guide preference, and task creation are managed by your Team Lead.
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-[#F8FAFC]/40 dark:divide-slate-800 dark:border-slate-800">
            {(roster?.members || []).map((m) => (
              <div
                key={m.userId}
                className="flex items-center justify-between gap-3 bg-white px-4 py-3 first:rounded-t-xl last:rounded-b-xl transition-colors hover:bg-slate-50/70"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      m.isTeamLead
                        ? "bg-emerald-100 text-[#047857] ring-1 ring-emerald-200"
                        : "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
                    }`}
                  >
                    {getInitials(m.fullName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {m.fullName}
                      </p>
                      {m.isTeamLead && <Crown className="h-3.5 w-3.5 text-amber-500" />}
                      {m.isTeamLead && (
                        <StudioBadge tone="emerald" className="whitespace-nowrap">
                          Team Lead
                        </StudioBadge>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {m.enrollmentCode}
                    </p>
                    {m.skills && m.skills.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {m.skills.map((sk) => (
                          <span
                            key={sk}
                            className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StudioBadge tone="neutral" className="whitespace-nowrap">
                    {!m.moduleResponsibility || m.moduleResponsibility === "Core Module Contributor"
                      ? "Team Member"
                      : m.moduleResponsibility}
                  </StudioBadge>
                  {roster?.isCallerLead && !m.isTeamLead && !roster.isRosterLocked && (
                    <>
                      <button
                        type="button"
                        title="Transfer Team Lead"
                        onClick={() => handleTransferLead(m.userId, m.fullName)}
                        aria-label={`Make ${m.fullName} team lead`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/50"
                      >
                        <Crown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.userId, m.fullName)}
                        aria-label={`Remove ${m.fullName}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </StudioCard>

        {/* Incoming Join Requests */}
        {roster?.incomingJoinRequests && roster.incomingJoinRequests.length > 0 && (
          <StudioCard className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Incoming Join Requests
            </h3>
            <div className="space-y-2.5">
              {roster.incomingJoinRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedApplicant(req)}
                      className="text-left text-xs font-semibold text-slate-900 underline-offset-2 hover:text-[#047857] hover:underline dark:text-slate-100"
                    >
                      {req.studentName} ({req.studentUsn})
                    </button>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Role: {req.desiredRole} {req.message ? `• "${req.message}"` : ""}
                    </p>
                  </div>
                  {req.status === "Pending" ? (
                    <div className="flex items-center gap-2">
                      <StudioButton
                        size="sm"
                        loading={busy}
                        onClick={() => handleJoinRequest(req.id, true)}
                      >
                        <Check className="h-3.5 w-3.5" /> Accept
                      </StudioButton>
                      <StudioButton
                        size="sm"
                        variant="secondary"
                        loading={busy}
                        onClick={() => handleJoinRequest(req.id, false)}
                      >
                        <X className="h-3.5 w-3.5" /> Decline
                      </StudioButton>
                    </div>
                  ) : (
                    <StudioBadge tone={statusToTone(req.status)}>{req.status}</StudioBadge>
                  )}
                </div>
              ))}
            </div>
          </StudioCard>
        )}

        {/* Sent Invitations */}
        {roster?.pendingInvitations && roster.pendingInvitations.length > 0 && (
          <StudioCard className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pending Invitations
            </h3>
            <div className="space-y-2">
              {roster.pendingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3 py-2.5 dark:border-slate-800"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {inv.inviteeName || inv.inviteeEnrollmentCode}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sent {formatShortDate(inv.invitedAtUtc)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StudioBadge tone={statusToTone(inv.status)}>{inv.status}</StudioBadge>
                    {roster.isCallerLead && inv.status === "Pending" && (
                      <StudioButton
                        size="sm"
                        variant="ghost"
                        onClick={() => handleCancelInvite(inv.id)}
                      >
                        Cancel
                      </StudioButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </StudioCard>
        )}
      </div>

      {/* Right Column: Official Guide & Preference */}
      <div className="space-y-6">
        <StudioCard className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {guidePref?.isOfficialGuideAssigned ? "Faculty Guide" : "Preferred Guide (Optional)"}
              </h3>
            </div>
            {guidePref?.guidePreferenceStatus && guidePref.guidePreferenceStatus !== "None" && (
              <StudioBadge tone={statusToTone(guidePref.guidePreferenceStatus)}>
                {guidePref.guidePreferenceStatus === "Accepted"
                  ? "Guide Accepted ✓"
                  : guidePref.guidePreferenceStatus}
              </StudioBadge>
            )}
          </div>

          {guidePref?.isOfficialGuideAssigned ? (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#047857] text-xs font-bold text-white shadow-2xs">
                  {getInitials(guidePref.officiallyAllocatedGuideName)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Officially Allocated
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {guidePref.officiallyAllocatedGuideName}
                  </p>
                  {guidePref.officiallyAllocatedGuideEmail && (
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span className="truncate">{guidePref.officiallyAllocatedGuideEmail}</span>
                    </p>
                  )}
                </div>
              </div>
              {guidePref.guideAllocationRemarks && (
                <p className="mt-3 border-t border-emerald-200/60 pt-2.5 text-xs text-slate-600 dark:text-slate-300">
                  {guidePref.guideAllocationRemarks}
                </p>
              )}
            </div>
          ) : guidePref?.preferredGuideName ? (
            <div
              className={
                guidePref.guidePreferenceStatus === "Accepted"
                  ? "rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30"
                  : "rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
              }
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {guidePref.guidePreferenceStatus === "Accepted"
                  ? "Pre-Approved by Guide — Ready for HOD/Coordinator Confirmation"
                  : guidePref.guidePreferenceStatus === "Rejected"
                    ? "Request Declined by Guide"
                    : "Waiting for Guide Acceptance"}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {guidePref.preferredGuideName}
              </p>
              {guidePref.guidePreferenceRemarks && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {guidePref.guidePreferenceRemarks}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Optional: You can request a faculty guide early. If they accept, HOD/Coordinator can confirm your team directly without reassigning.
            </p>
          )}

          {guidePref?.canModifyPreference && (
            <StudioButton
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setSelectedGuideId(guidePref.preferredGuideUserId || "");
                setGuideRemarks(guidePref.guidePreferenceRemarks || "");
                setGuideOpen(true);
              }}
            >
              <Send className="h-3.5 w-3.5" />
              {guidePref.preferredGuideName ? "Update Guide Preference" : "Request Preferred Guide"}
            </StudioButton>
          )}

          {guidePref?.reassignmentHistory && guidePref.reassignmentHistory.length > 0 && (
            <div className="space-y-3 border-t border-[#E2E8F0] pt-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Reassignment History
              </p>
              <div className="relative space-y-3 border-l-2 border-slate-200 pl-4">
                {guidePref.reassignmentHistory.map((item) => (
                  <div key={item.id} className="relative text-[11px]">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-600 ring-1 ring-slate-200"
                    />
                    <p className="font-semibold text-[#0F172A]">
                      {item.previousGuideName ? `${item.previousGuideName} → ` : ""}
                      {item.newGuideName}
                    </p>
                    <p className="mt-0.5 text-[#64748B]">{item.reason}</p>
                    <p className="mt-0.5 text-[10px] text-[#94A3B8]">
                      Approved by {item.approvedByName} • {formatShortDate(item.approvedAtUtc)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </StudioCard>
      </div>

      {/* Edit Team Details Drawer */}
      <StudioDrawer
        open={editTeamOpen}
        onClose={() => setEditTeamOpen(false)}
        title="Edit Team & Project Details"
        subtitle="Update your project title, abstract, domain, or needed skills."
      >
        <form onSubmit={handleSaveTeamDetails} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Project Title
            </label>
            <input
              type="text"
              value={teamTitleInput}
              onChange={(e) => setTeamTitleInput(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Abstract
            </label>
            <textarea
              rows={4}
              value={teamAbstractInput}
              onChange={(e) => setTeamAbstractInput(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Domain Tag
              </label>
              <input
                type="text"
                value={teamDomainInput}
                onChange={(e) => setTeamDomainInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Required Skills (CSV)
              </label>
              <input
                type="text"
                value={teamSkillsInput}
                onChange={(e) => setTeamSkillsInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <StudioButton type="button" variant="secondary" onClick={() => setEditTeamOpen(false)}>
              Cancel
            </StudioButton>
            <StudioButton type="submit" loading={busy}>
              Save Details
            </StudioButton>
          </div>
        </form>
      </StudioDrawer>

      {/* Invite Eligible Peer Drawer */}
      <StudioDrawer
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Eligible Peers"
        subtitle="Search classmates who are eligible to join your team."
      >
        <div className="space-y-4">
          <input
            type="text"
            value={peerSearch}
            onChange={(e) => setPeerSearch(e.target.value)}
            placeholder="Search by name, USN, or skill..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            type="text"
            value={inviteMessage}
            onChange={(e) => setInviteMessage(e.target.value)}
            placeholder="Optional invitation note..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <div className="space-y-2.5">
            {peersQuery.isLoading ? (
              <StudioSkeleton className="h-20" />
            ) : (peersQuery.data || []).length === 0 ? (
              <p className="text-xs text-slate-500">No matching eligible peers found.</p>
            ) : (
              (peersQuery.data || []).map((peer) => (
                <div
                  key={peer.studentId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {peer.fullName}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {peer.enrollmentCode} • {peer.departmentCode}
                    </p>
                  </div>
                  <StudioButton
                    size="sm"
                    loading={invitingPeerId === peer.studentId}
                    disabled={invitingPeerId !== null}
                    onClick={() => handleInvitePeer(peer.studentId)}
                  >
                    <Users className="h-3.5 w-3.5" /> Invite
                  </StudioButton>
                </div>
              ))
            )}
          </div>
        </div>
      </StudioDrawer>

      {/* Guide Preference Drawer */}
      <StudioDrawer
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Select Preferred Guide"
        subtitle="Your coordinator will review and confirm official guide allocation."
      >
        <form onSubmit={handleSubmitGuidePreference} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Faculty Mentor *
            </label>
            <select
              required
              value={selectedGuideId}
              onChange={(e) => setSelectedGuideId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Select faculty member...</option>
              {(guidesQuery.data || []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.fullName} ({g.departmentCode || "Faculty"})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Remarks
            </label>
            <textarea
              rows={3}
              value={guideRemarks}
              onChange={(e) => setGuideRemarks(e.target.value)}
              placeholder="Why does your project align with this mentor's research?"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <StudioButton type="button" variant="secondary" onClick={() => setGuideOpen(false)}>
              Cancel
            </StudioButton>
            <StudioButton type="submit" loading={busy}>
              Submit Preference
            </StudioButton>
          </div>
        </form>
      </StudioDrawer>

      <JoinRequestProfileModal
        request={selectedApplicant}
        busy={busy}
        onClose={() => setSelectedApplicant(null)}
        onRespond={async (id, accept) => {
          await handleJoinRequest(id, accept);
          setSelectedApplicant(null);
        }}
      />

      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => !busy && setConfirmAction(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">{confirmAction.title}</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                {confirmAction.description}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <StudioButton
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </StudioButton>
              <StudioButton
                type="button"
                loading={busy}
                className={confirmAction.danger ? "bg-rose-600 hover:bg-rose-700 text-white" : undefined}
                onClick={async () => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  await fn();
                }}
              >
                {confirmAction.confirmLabel}
              </StudioButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
