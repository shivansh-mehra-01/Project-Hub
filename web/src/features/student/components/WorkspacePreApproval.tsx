"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Lightbulb,
  Search,
  Send,
  Sparkles,
  UserCheck,
  UserPlus,
  Users2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { Textarea } from "@/design-system/components/Textarea";
import { Modal } from "@/design-system/components/Modal";
import { ConfirmationDialog } from "@/design-system/patterns/PageStates";
import { studentApi } from "@/lib/api/studentApi";
import {
  DashboardProjectSummaryDto,
  EligiblePeerDto,
  FacultyGuideSummaryDto,
  SimilarityCheckResultDto,
  StudentGuidePreferenceDto,
  StudentTeamRosterDto,
  TeamInvitationDto,
} from "@/lib/api/types";
import {
  PREDEFINED_DOMAINS,
  UN_SDG_GOALS,
  formatSdgLabel,
} from "@/features/shared/projectIdeaCatalog";
import { showToast } from "@/lib/toast";

export interface WorkspacePreApprovalProps {
  activeProject?: DashboardProjectSummaryDto;
  teamRoster: StudentTeamRosterDto | null;
  sentInvitations: TeamInvitationDto[];
  guidePreference: StudentGuidePreferenceDto | null;
  facultyGuides: FacultyGuideSummaryDto[];
  currentUserId: string;
  isSoloTrack: boolean;
  onRefresh: () => Promise<void>;
  onRosterChange: (roster: StudentTeamRosterDto) => void;
  onFetchInvitations: () => Promise<void>;
  onFetchGuidePreference: () => Promise<void>;
  onFetchFacultyGuides: () => Promise<void>;
}

export const WorkspacePreApproval: React.FC<WorkspacePreApprovalProps> = ({
  activeProject,
  teamRoster,
  sentInvitations,
  guidePreference,
  facultyGuides,
  currentUserId,
  isSoloTrack,
  onRefresh,
  onRosterChange,
  onFetchInvitations,
  onFetchGuidePreference,
  onFetchFacultyGuides,
}) => {
  const isRosterLocked = Boolean(teamRoster?.isRosterLocked || activeProject?.isRosterLocked);
  const isTeamLead = Boolean(teamRoster ? teamRoster.isCallerLead : activeProject?.isLeader);
  const projectStatus = activeProject?.status || teamRoster?.status || "Draft";
  const isDraft = projectStatus === "Draft" || projectStatus === "Rejected";

  const rosterMembers = teamRoster?.members?.length
    ? teamRoster.members
    : activeProject?.members || [];

  const [step, setStep] = useState<"idea" | "team" | "submit">("idea");

  // Team & Invite State
  const [inviteUsn, setInviteUsn] = useState("");
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [showPeersModal, setShowPeersModal] = useState(false);
  const [eligiblePeers, setEligiblePeers] = useState<EligiblePeerDto[]>([]);
  const [peersLoading, setPeersLoading] = useState(false);
  const [peerSearchTerm, setPeerSearchTerm] = useState("");
  const [showTransferLeadModal, setShowTransferLeadModal] = useState(false);
  const [selectedTransferUserId, setSelectedTransferUserId] = useState("");
  const [publishing, setPublishing] = useState(false);

  // Guide Modal State
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [selectedGuideId, setSelectedGuideId] = useState("");
  const [guideRemarks, setGuideRemarks] = useState("");
  const [isSubmittingGuide, setIsSubmittingGuide] = useState(false);
  const [guideSearchTerm, setGuideSearchTerm] = useState("");

  // Proposal Form State
  const [proposalTitle, setProposalTitle] = useState(activeProject?.title || teamRoster?.title || "");
  const [proposalAbstract, setProposalAbstract] = useState(activeProject?.abstract || teamRoster?.abstract || "");
  const [proposalDomain, setProposalDomain] = useState(
    activeProject?.domainTag || teamRoster?.domainTag || PREDEFINED_DOMAINS[0]
  );
  const [proposalSdg, setProposalSdg] = useState(activeProject?.sdgGoal || "SDG-9");
  const [similarityResult, setSimilarityResult] = useState<SimilarityCheckResultDto | null>(null);
  const [checkingSimilarity, setCheckingSimilarity] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submittingProposal, setSubmittingProposal] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant?: "danger" | "primary";
    onConfirm: () => Promise<void>;
  } | null>(null);

  const handleTogglePublish = async () => {
    if (!teamRoster) return;
    try {
      setPublishing(true);
      const updated = await studentApi.publishCurrentTeam();
      onRosterChange(updated);
      await onRefresh();
      showToast("Team published in Join Existing Team.", "success");
    } catch (err: unknown) {
      showToast((err as Error)?.message || "Could not update publish status.", "error");
    } finally {
      setPublishing(false);
    }
  };

  const handleOpenPeersModal = async () => {
    setShowPeersModal(true);
    setPeerSearchTerm("");
    setInviteUsn("");
    try {
      setPeersLoading(true);
      const peers = await studentApi.getEligiblePeers();
      setEligiblePeers(peers || []);
    } catch {
      setEligiblePeers([]);
    } finally {
      setPeersLoading(false);
    }
  };

  const handleInviteByUsn = async (usn: string) => {
    if (!usn.trim()) return;
    try {
      setIsSendingInvite(true);
      await studentApi.sendTeamInvitation({ enrollmentCode: usn.trim() });
      setInviteUsn("");
      await onFetchInvitations();
      showToast(`Invitation sent to ${usn.trim()}.`, "success");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not send invitation.", "error");
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleJoinRequestAction = async (requestId: string, accept: boolean) => {
    try {
      if (accept) {
        await studentApi.acceptJoinRequest(requestId);
        showToast("Member added to team.", "success");
      } else {
        await studentApi.rejectJoinRequest(requestId);
        showToast("Join request declined.", "success");
      }
      await onRefresh();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not process join request.", "error");
    }
  };

  const handleCancelInvite = async (invitationId: string) => {
    try {
      await studentApi.cancelInvitation(invitationId);
      await onFetchInvitations();
      showToast("Invitation cancelled.", "success");
    } catch {
      showToast("Could not cancel invitation.", "error");
    }
  };

  const handleRemoveMember = (memberUserId: string, memberName: string) => {
    setConfirmDialog({
      open: true,
      title: "Remove Team Member",
      description: `Remove ${memberName} from the team?`,
      confirmLabel: "Remove",
      variant: "danger",
      onConfirm: async () => {
        await studentApi.removeMember(memberUserId);
        await onRefresh();
        showToast(`${memberName} removed.`, "success");
      },
    });
  };

  const handleLeaveTeam = () => {
    setConfirmDialog({
      open: true,
      title: "Leave Team",
      description: "Are you sure you want to leave this team?",
      confirmLabel: "Leave Team",
      variant: "danger",
      onConfirm: async () => {
        await studentApi.leaveTeam();
        await onRefresh();
      },
    });
  };

  const handleTransferLead = async () => {
    if (!selectedTransferUserId) return;
    try {
      await studentApi.transferLeadership({ targetStudentId: selectedTransferUserId });
      setShowTransferLeadModal(false);
      await onRefresh();
      showToast("Team leadership transferred.", "success");
    } catch (err: unknown) {
      showToast((err as Error)?.message || "Could not transfer leadership.", "error");
    }
  };

  const handleOpenGuideModal = async () => {
    setSelectedGuideId(guidePreference?.preferredGuideUserId || "");
    setGuideRemarks("");
    setGuideSearchTerm("");
    setIsGuideModalOpen(true);
    await onFetchFacultyGuides();
  };

  const handleSaveGuidePreference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuideId) return;
    try {
      setIsSubmittingGuide(true);
      await studentApi.submitGuidePreference({
        guideUserId: selectedGuideId,
        remarks: guideRemarks.trim() || undefined,
      });
      await onFetchGuidePreference();
      setIsGuideModalOpen(false);
      showToast("Preferred faculty guide saved.", "success");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not save guide preference.", "error");
    } finally {
      setIsSubmittingGuide(false);
    }
  };

  const handleCheckSimilarity = async () => {
    if (proposalTitle.trim().length < 5 || proposalAbstract.trim().length < 20) {
      setActionMsg({ type: "error", text: "Enter a title (5+ chars) and abstract (20+ chars) first." });
      return;
    }
    try {
      setCheckingSimilarity(true);
      setActionMsg(null);
      const res = await studentApi.checkSimilarity({
        title: proposalTitle.trim(),
        abstract: proposalAbstract.trim(),
        excludeTeamId: activeProject?.teamId,
      });
      setSimilarityResult(res);
    } catch {
      setActionMsg({ type: "error", text: "Could not run originality check." });
    } finally {
      setCheckingSimilarity(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!activeProject?.teamId) return;
    try {
      setSavingDraft(true);
      setActionMsg(null);
      await studentApi.updateIdea(activeProject.teamId, {
        title: proposalTitle.trim(),
        abstract: proposalAbstract.trim(),
        domainTag: proposalDomain,
        sdgCode: proposalSdg,
      });
      await onRefresh();
      setActionMsg({ type: "success", text: "Project draft saved." });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setActionMsg({ type: "error", text: msg || "Could not save draft." });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!activeProject?.teamId) return;
    try {
      setSubmittingProposal(true);
      setActionMsg(null);
      await studentApi.updateIdea(activeProject.teamId, {
        title: proposalTitle.trim(),
        abstract: proposalAbstract.trim(),
        domainTag: proposalDomain,
        sdgCode: proposalSdg,
      });
      if (projectStatus === "Rejected") {
        await studentApi.resubmitProposal(activeProject.teamId, {});
      } else {
        await studentApi.submitProposal(activeProject.teamId, {});
      }
      setConfirmSubmitOpen(false);
      await onRefresh();
      showToast("Proposal submitted for faculty review.", "success");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setActionMsg({ type: "error", text: msg || "Could not submit proposal." });
      setConfirmSubmitOpen(false);
    } finally {
      setSubmittingProposal(false);
    }
  };

  const filteredPeers = eligiblePeers.filter((p) => {
    const q = peerSearchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.enrollmentCode.toLowerCase().includes(q) ||
      p.skills.some((s) => s.toLowerCase().includes(q))
    );
  });

  const filteredGuides = facultyGuides.filter((g) => {
    const q = guideSearchTerm.trim().toLowerCase();
    if (!q) return true;
    return g.fullName.toLowerCase().includes(q) || (g.designation || "").toLowerCase().includes(q);
  });

  const pendingJoinRequests = teamRoster?.incomingJoinRequests?.filter((r) => r.status === "Pending") || [];
  const pendingInvites = sentInvitations.filter((i) => i.status === "Pending");
  const memberCount = rosterMembers.length;
  const maxMembers = teamRoster?.maxTeamSize || 4;
  const minMembers = teamRoster?.minTeamSize || 1;
  const ideaReady = proposalTitle.trim().length >= 5 && proposalAbstract.trim().length >= 20;
  const teamReady = isSoloTrack || (memberCount >= minMembers && memberCount <= maxMembers);

  // PENDING APPROVAL VIEW (Read-only status tracker)
  if (!isDraft) {
    const stages = [
      { key: "PendingGuide", label: "Faculty Guide Review" },
      { key: "PendingCoordinator", label: "Coordinator Review" },
      { key: "PendingHOD", label: "HOD Final Approval" },
    ];
    const currentIdx = stages.findIndex((s) => s.key === projectStatus);

    return (
      <div className="space-y-5">
        <Card className="border-[var(--border-subtle)]">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--brand-primary)]" />
                Approval Status: {projectStatus.replace("Pending", "Awaiting ")}
              </CardTitle>
              <Badge variant="warning" size="sm">Under Review</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {stages.map((st, idx) => {
                const done = currentIdx > idx;
                const active = currentIdx === idx;
                return (
                  <div
                    key={st.key}
                    className={`p-3 rounded-lg border text-xs ${
                      done
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : active
                        ? "bg-blue-50 border-blue-200 text-blue-900 font-medium"
                        : "bg-[var(--surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    Step {idx + 1}: {st.label}
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-subtle)] text-sm">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Project Idea</p>
                <p className="font-semibold text-[var(--text-primary)]">{proposalTitle}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">{proposalDomain} · {proposalSdg}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">Faculty Guide & Team ({memberCount} members)</p>
                <p className="font-medium text-[var(--text-primary)]">
                  {activeProject?.guideName || guidePreference?.preferredGuideName || "Pending Assignment"}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {rosterMembers.map((m) => m.fullName).join(", ")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {projectStatus === "Rejected" && (
        <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Returned for Revision</p>
            <p className="mt-0.5">
              Please update your proposal details and resubmit.
            </p>
          </div>
        </div>
      )}

      {actionMsg && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between ${
            actionMsg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <span>{actionMsg.text}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="underline ml-3">
            Dismiss
          </button>
        </div>
      )}

      {/* Clean 3-Step Horizontal Stepper */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setStep("idea")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
            step === "idea"
              ? "bg-[var(--brand-primary)] text-white"
              : "bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          1. Project Idea {ideaReady && "✓"}
        </button>

        {!isSoloTrack && (
          <button
            type="button"
            onClick={() => setStep("team")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              step === "team"
                ? "bg-[var(--brand-primary)] text-white"
                : "bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Users2 className="w-4 h-4" />
            2. Team Members ({memberCount}/{maxMembers})
          </button>
        )}

        <button
          type="button"
          onClick={() => setStep("submit")}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
            step === "submit"
              ? "bg-[var(--brand-primary)] text-white"
              : "bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          {isSoloTrack ? "2. Guide & Submit" : "3. Guide & Submit"}
        </button>
      </div>

      {/* STEP 1: PROJECT IDEA */}
      {step === "idea" && (
        <Card className="border-[var(--border-subtle)]">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Project Idea & Proposal</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Project Title"
              value={proposalTitle}
              onChange={(e) => setProposalTitle(e.target.value)}
              disabled={!isTeamLead}
              placeholder="Enter clear project title..."
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Domain</label>
                <select
                  value={proposalDomain}
                  onChange={(e) => setProposalDomain(e.target.value)}
                  disabled={!isTeamLead}
                  className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-2.5 bg-[var(--surface-primary)]"
                >
                  {PREDEFINED_DOMAINS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                  {!PREDEFINED_DOMAINS.includes(proposalDomain as (typeof PREDEFINED_DOMAINS)[number]) && proposalDomain && (
                    <option value={proposalDomain}>{proposalDomain}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">UN SDG Goal</label>
                <select
                  value={proposalSdg}
                  onChange={(e) => setProposalSdg(e.target.value)}
                  disabled={!isTeamLead}
                  className="w-full h-9 text-sm border border-[var(--border-subtle)] rounded-md px-2.5 bg-[var(--surface-primary)]"
                >
                  {UN_SDG_GOALS.map((g) => (
                    <option key={g.code} value={g.code}>{formatSdgLabel(g.code)}</option>
                  ))}
                </select>
              </div>
            </div>
            <Textarea
              label="Abstract / Problem & Solution"
              value={proposalAbstract}
              onChange={(e) => setProposalAbstract(e.target.value)}
              disabled={!isTeamLead}
              rows={5}
              placeholder="Describe the problem, proposed solution, and expected outcomes (min 20 chars)..."
            />

            {similarityResult && (
              <div className="p-3 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border-subtle)] text-xs space-y-1">
                <p className="font-semibold text-[var(--text-primary)]">
                  Originality Check: {Math.max(0, 100 - Math.round(similarityResult.similarityScorePct))}% Unique
                </p>
                {similarityResult.similarProjectTitle && (
                  <p className="text-[var(--text-secondary)]">
                    Closest archived match: {similarityResult.similarProjectTitle}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {isTeamLead ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCheckSimilarity}
                    isLoading={checkingSimilarity}
                  >
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    Check Originality
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={handleSaveDraft} isLoading={savingDraft}>
                    Save Draft
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-[var(--text-muted)]">Only the Team Lead can edit the project idea.</span>
              )}
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setStep(isSoloTrack ? "submit" : "team")}
              >
                Next: {isSoloTrack ? "Guide & Submit" : "Team Members"} →
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 2: TEAM MEMBERS */}
      {step === "team" && !isSoloTrack && (
        <div className="space-y-4">
          <Card className="border-[var(--border-subtle)]">
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">
                  Team Members ({memberCount}/{maxMembers})
                </CardTitle>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Minimum {minMembers} members required to submit.
                </p>
              </div>
              {isTeamLead && !isRosterLocked && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={handleTogglePublish} isLoading={publishing} disabled={Boolean(teamRoster?.isPublished)}>
                    <Compass className="w-3.5 h-3.5 mr-1.5" />
                    {teamRoster?.isPublished ? "Published" : "Publish Team"}
                  </Button>
                  <Button variant="primary" size="sm" onClick={handleOpenPeersModal}>
                    <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                    Invite Classmate
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {rosterMembers.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)]"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[var(--text-primary)]">{m.fullName}</span>
                      {m.isTeamLead && <Badge variant="success" size="sm">Lead</Badge>}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {m.enrollmentCode} {m.moduleResponsibility ? `· ${m.moduleResponsibility}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isTeamLead && !isRosterLocked && !m.isTeamLead && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedTransferUserId(m.userId);
                            setShowTransferLeadModal(true);
                          }}
                        >
                          Make Lead
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleRemoveMember(m.userId, m.fullName)}>
                          Remove
                        </Button>
                      </>
                    )}
                    {!isTeamLead && !isRosterLocked && m.userId === currentUserId && (
                      <Button variant="ghost" size="sm" onClick={handleLeaveTeam}>
                        Leave
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              {/* Incoming Join Requests */}
              {isTeamLead && pendingJoinRequests.length > 0 && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Incoming Join Requests ({pendingJoinRequests.length})
                  </p>
                  {pendingJoinRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[var(--surface-secondary)] text-xs"
                    >
                      <div>
                        <p className="font-medium text-[var(--text-primary)]">
                          {req.studentName} ({req.studentUsn})
                        </p>
                        <p className="text-[var(--text-secondary)]">Role: {req.desiredRole}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button variant="primary" size="sm" onClick={() => void handleJoinRequestAction(req.id, true)}>
                          Accept
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => void handleJoinRequestAction(req.id, false)}>
                          Decline
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Sent Invitations */}
              {isTeamLead && pendingInvites.length > 0 && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Pending Sent Invitations ({pendingInvites.length})
                  </p>
                  {pendingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-[var(--border-subtle)] text-xs"
                    >
                      <span>
                        {inv.inviteeName} ({inv.inviteeEnrollmentCode})
                      </span>
                      <Button variant="ghost" size="sm" onClick={() => void handleCancelInvite(inv.id)}>
                        Cancel
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-between pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setStep("idea")}>
                  ← Back to Idea
                </Button>
                <Button type="button" variant="primary" size="sm" onClick={() => setStep("submit")}>
                  Next: Guide & Submit →
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* STEP 3: GUIDE & SUBMIT */}
      {step === "submit" && (
        <Card className="border-[var(--border-subtle)]">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Faculty Guide & Final Submission</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Guide Preference / Assignment */}
            <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-secondary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[var(--text-muted)]">Faculty Guide</p>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {activeProject?.guideName || guidePreference?.preferredGuideName || "No guide requested yet"}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  You can request a preferred guide. Your Coordinator or HOD can also assign or update your guide.
                </p>
              </div>
              {isTeamLead && (
                <Button variant="secondary" size="sm" onClick={handleOpenGuideModal}>
                  <UserCheck className="w-3.5 h-3.5 mr-1.5" />
                  {guidePreference?.preferredGuideUserId ? "Change Request" : "Request Guide"}
                </Button>
              )}
            </div>

            {/* Readiness Summary */}
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[var(--text-primary)]">Submission Checklist</p>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 ${ideaReady ? "text-emerald-600" : "text-[var(--text-muted)]"}`} />
                <span>Project Title (5+ chars) & Abstract (20+ chars)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 ${teamReady ? "text-emerald-600" : "text-[var(--text-muted)]"}`} />
                <span>
                  Team Size ({memberCount}/{minMembers}–{maxMembers} members)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep(isSoloTrack ? "idea" : "team")}
              >
                ← Back
              </Button>
              {isTeamLead && (
                <Button
                  type="button"
                  variant="primary"
                  disabled={!ideaReady || !teamReady}
                  onClick={() => setConfirmSubmitOpen(true)}
                >
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  Lock Team & Submit Proposal
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Invite Classmate Modal */}
      <Modal isOpen={showPeersModal} onClose={() => setShowPeersModal(false)} title="Invite Classmate" size="md">
        <div className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={inviteUsn}
              onChange={(e) => setInviteUsn(e.target.value)}
              placeholder="Invite directly by Enrollment / USN..."
            />
            <Button
              variant="primary"
              size="sm"
              isLoading={isSendingInvite}
              onClick={() => void handleInviteByUsn(inviteUsn)}
            >
              Invite
            </Button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={peerSearchTerm}
              onChange={(e) => setPeerSearchTerm(e.target.value)}
              placeholder="Or search unallocated classmates by name or skill..."
              className="pl-8"
            />
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2">
            {peersLoading ? (
              <p className="text-xs text-[var(--text-secondary)] text-center py-6">Loading classmates...</p>
            ) : filteredPeers.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] text-center py-6">No matching classmates found.</p>
            ) : (
              filteredPeers.map((peer) => (
                <div
                  key={peer.studentId}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--border-subtle)] text-xs"
                >
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{peer.fullName}</p>
                    <p className="text-[var(--text-secondary)]">
                      {peer.enrollmentCode} {peer.skills.length > 0 ? `· ${peer.skills.slice(0, 3).join(", ")}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isSendingInvite}
                    onClick={() => void handleInviteByUsn(peer.enrollmentCode)}
                  >
                    Invite
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Request Guide Modal */}
      <Modal
        isOpen={isGuideModalOpen}
        onClose={() => setIsGuideModalOpen(false)}
        title="Request Preferred Faculty Guide"
        size="md"
      >
        <form onSubmit={handleSaveGuidePreference} className="space-y-4">
          <Input
            value={guideSearchTerm}
            onChange={(e) => setGuideSearchTerm(e.target.value)}
            placeholder="Search faculty by name or designation..."
          />
          <div className="max-h-56 overflow-y-auto space-y-2">
            {filteredGuides.map((g) => {
              const available = g.currentMentoredTeams < g.maxMentorTeams;
              return (
                <label
                  key={g.id}
                  className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer ${
                    selectedGuideId === g.id
                      ? "border-[var(--brand-primary)] bg-blue-50/40"
                      : "border-[var(--border-subtle)]"
                  } ${!available ? "opacity-50" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="preferredGuide"
                      value={g.id}
                      checked={selectedGuideId === g.id}
                      disabled={!available}
                      onChange={() => setSelectedGuideId(g.id)}
                    />
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{g.fullName}</p>
                      <p className="text-[var(--text-secondary)]">{g.designation || "Faculty"}</p>
                    </div>
                  </div>
                  <Badge variant={available ? "success" : "neutral"} size="sm">
                    {g.currentMentoredTeams}/{g.maxMentorTeams} teams
                  </Badge>
                </label>
              );
            })}
          </div>
          <Textarea
            label="Optional Note"
            value={guideRemarks}
            onChange={(e) => setGuideRemarks(e.target.value)}
            rows={2}
            placeholder="Why does your project align with this faculty's expertise?"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setIsGuideModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!selectedGuideId} isLoading={isSubmittingGuide}>
              Save Guide Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Leadership Modal */}
      <Modal
        isOpen={showTransferLeadModal}
        onClose={() => setShowTransferLeadModal(false)}
        title="Transfer Team Leadership"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            Transfer Team Lead permissions to the selected member?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowTransferLeadModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleTransferLead}>
              Confirm Transfer
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Proposal Submission */}
      <ConfirmationDialog
        isOpen={confirmSubmitOpen}
        onClose={() => setConfirmSubmitOpen(false)}
        onConfirm={handleFinalSubmit}
        title="Lock Team & Submit Proposal"
        description="Once submitted, your team roster will be locked and sent for Faculty Guide / Coordinator / HOD review."
        confirmText="Lock & Submit"
        isLoading={submittingProposal}
      />

      {confirmDialog && (
        <ConfirmationDialog
          isOpen={confirmDialog.open}
          onClose={() => setConfirmDialog(null)}
          onConfirm={async () => {
            await confirmDialog.onConfirm();
            setConfirmDialog(null);
          }}
          title={confirmDialog.title}
          description={confirmDialog.description}
          confirmText={confirmDialog.confirmLabel}
          variant={confirmDialog.variant}
        />
      )}
    </div>
  );
};
