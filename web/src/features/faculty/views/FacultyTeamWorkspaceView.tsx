"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { facultyApi } from "@/lib/api/facultyApi";
import {
  ArtifactSlotDto,
  ProjectMilestoneDto,
  WeeklyLogDto,
} from "@/lib/api/types";
import { DeliverableVaultTable } from "../components/DeliverableVaultTable";
import { TeamPhaseReviewPanel } from "../components/TeamPhaseReviewPanel";
import { TeamChatPanel } from "@/features/shared/TeamChatPanel";
import { useTeamChatUnreadCount } from "@/features/shared/useTeamChatUnreadCount";
import {
  ProposalDecisionModal,
  ProposalDecisionType,
} from "../components/ProposalDecisionModal";
import { Card, CardHeader, CardTitle, CardContent } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { Modal } from "@/design-system/components/Modal";
import { Textarea } from "@/design-system/components/Textarea";
import { TabBar } from "@/design-system/patterns/TabBar";
import { ConfirmationDialog } from "@/design-system/patterns/PageStates";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import { showToast } from "@/lib/toast";
import {
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  ShieldAlert,
  Users,
  CheckCircle2,
  RotateCcw,
  XCircle,
  ExternalLink,
  Download,
  Lock,
  Unlock,
} from "lucide-react";

export interface FacultyTeamWorkspaceViewProps {
  teamId: string;
}

export const FacultyTeamWorkspaceView: React.FC<FacultyTeamWorkspaceViewProps> = ({
  teamId,
}) => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<
    "overview" | "milestones" | "logs" | "deliverables" | "submission" | "proposal" | "phases" | "chat"
  >("overview");
  const chatUnreadCount = useTeamChatUnreadCount(teamId, Boolean(teamId));

  // Milestone review modal state
  const [milestoneReviewTarget, setMilestoneReviewTarget] = useState<{
    milestone: ProjectMilestoneDto;
    isApproved: boolean;
  } | null>(null);
  const [milestoneFeedback, setMilestoneFeedback] = useState("");
  const [reviewingMilestone, setReviewingMilestone] = useState(false);

  // Weekly log verification modal state
  const [logVerifyTarget, setLogVerifyTarget] = useState<{
    log: WeeklyLogDto;
    isVerified: boolean;
  } | null>(null);
  const [logRemarks, setLogRemarks] = useState("");
  const [verifyingLog, setVerifyingLog] = useState(false);

  // Final report review modal state
  const [submissionReviewTarget, setSubmissionReviewTarget] = useState<{
    isApproved: boolean;
  } | null>(null);
  const [submissionFeedback, setSubmissionFeedback] = useState("");
  const [reviewingSubmission, setReviewingSubmission] = useState(false);

  // Closure / Reopen modal state
  const [closureAction, setClosureAction] = useState<"close" | "reopen" | null>(null);
  const [closureText, setClosureText] = useState("");
  const [processingClosure, setProcessingClosure] = useState(false);

  const [decisionModal, setDecisionModal] = useState<{
    isOpen: boolean;
    type: ProposalDecisionType;
  }>({
    isOpen: false,
    type: "endorse",
  });
  const [selectedMember, setSelectedMember] = useState<{
    userId: string;
    fullName: string;
    enrollmentCode: string;
    isTeamLead: boolean;
    moduleResponsibility?: string;
    skills?: string[];
    email?: string;
    phoneNumber?: string;
    gitHubHandle?: string;
    departmentName?: string;
    avatarUrl?: string;
  } | null>(null);

  const workspaceQuery = useQuery({
    queryKey: ["faculty", "team-workspace", teamId],
    queryFn: async () => {
      const teams = await facultyApi.getMentoredTeams();
      const targetTeam = teams.find((t) => t.teamId === teamId);
      if (!targetTeam) {
        return { unauthorized: true as const, team: null, artifacts: [], supervisedDetail: null, submission: null, closureReadiness: null };
      }

      const [arts, detail, sub, readiness] = await Promise.all([
        facultyApi.getTeamArtifacts(teamId),
        facultyApi.getSupervisedTeamDetail(teamId).catch(() => null),
        facultyApi.getTeamSubmission(teamId).catch(() => null),
        facultyApi.getClosureReadiness(teamId).catch(() => null),
      ]);
      return {
        unauthorized: false as const,
        team: targetTeam,
        artifacts: arts,
        supervisedDetail: detail,
        submission: sub,
        closureReadiness: readiness,
      };
    },
    enabled: Boolean(teamId),
  });

  const queryErrorObj = workspaceQuery.error as { status?: number; message?: string } | null;
  const isUnauthorized =
    workspaceQuery.data?.unauthorized === true ||
    queryErrorObj?.status === 403 ||
    queryErrorObj?.status === 404;
  const team = workspaceQuery.data?.team ?? null;
  const artifacts = workspaceQuery.data?.artifacts ?? [];
  const supervisedDetail = workspaceQuery.data?.supervisedDetail ?? null;
  const submission = workspaceQuery.data?.submission ?? null;
  const closureReadiness = workspaceQuery.data?.closureReadiness ?? null;
  const isLoading = workspaceQuery.isLoading;
  const error =
    !isUnauthorized && workspaceQuery.error
      ? workspaceQuery.error instanceof Error
        ? workspaceQuery.error.message
        : "Failed to load project workspace."
      : null;

  const loadWorkspace = async () => {
    await queryClient.invalidateQueries({ queryKey: ["faculty", "team-workspace", teamId] });
  };

  const handleConfirmMilestoneReview = async () => {
    if (!milestoneReviewTarget) return;
    if (!milestoneReviewTarget.isApproved && milestoneFeedback.trim().length < 5) {
      showToast("Please provide revision feedback (at least 5 characters).", "error");
      return;
    }
    setReviewingMilestone(true);
    try {
      await facultyApi.reviewSupervisionMilestone(milestoneReviewTarget.milestone.id, {
        isApproved: milestoneReviewTarget.isApproved,
        feedback: milestoneFeedback.trim() || "Milestone approved by faculty guide.",
      });
      showToast(
        milestoneReviewTarget.isApproved
          ? "Milestone approved."
          : "Revision requested for milestone.",
        "success"
      );
      setMilestoneReviewTarget(null);
      setMilestoneFeedback("");
      await loadWorkspace();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to review milestone.", "error");
    } finally {
      setReviewingMilestone(false);
    }
  };

  const handleConfirmLogVerification = async () => {
    if (!logVerifyTarget) return;
    setVerifyingLog(true);
    try {
      await facultyApi.verifySupervisionLog(logVerifyTarget.log.id, {
        isVerified: logVerifyTarget.isVerified,
        mentorRemarks: logRemarks.trim() || undefined,
      });
      showToast(
        logVerifyTarget.isVerified ? "Weekly log verified." : "Weekly log feedback recorded.",
        "success"
      );
      setLogVerifyTarget(null);
      setLogRemarks("");
      await loadWorkspace();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update log verification.", "error");
    } finally {
      setVerifyingLog(false);
    }
  };

  const handleDownloadSubmissionReport = async () => {
    if (!submission?.id) return;
    try {
      const blob = await facultyApi.downloadSubmissionReport(submission.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = submission.reportFileName || "final-report.pdf";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to download final report.", "error");
    }
  };

  const handleConfirmSubmissionReview = async () => {
    if (!submission || !submissionReviewTarget) return;
    if (!submissionReviewTarget.isApproved && submissionFeedback.trim().length < 5) {
      showToast("Please provide revision feedback (at least 5 characters).", "error");
      return;
    }
    setReviewingSubmission(true);
    try {
      await facultyApi.reviewFinalSubmission(submission.id, {
        isApproved: submissionReviewTarget.isApproved,
        feedback: submissionFeedback.trim() || "Final project report accepted.",
      });
      showToast(
        submissionReviewTarget.isApproved
          ? "Final project report accepted."
          : "Final project report returned for revision.",
        "success"
      );
      setSubmissionReviewTarget(null);
      setSubmissionFeedback("");
      await loadWorkspace();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to review final report.", "error");
    } finally {
      setReviewingSubmission(false);
    }
  };

  const handleConfirmClosureAction = async () => {
    if (!closureAction) return;
    if (closureText.trim().length < 5) {
      showToast("Please enter remarks/reason (at least 5 characters).", "error");
      return;
    }
    setProcessingClosure(true);
    try {
      if (closureAction === "close") {
        await facultyApi.formallyCloseProject(teamId, { closureRemarks: closureText.trim() });
        showToast("Project formally closed and archived to student portfolios.", "success");
      } else {
        await facultyApi.reopenClosedProject(teamId, { reason: closureText.trim() });
        showToast("Closed project reopened for remediation.", "success");
      }
      setClosureAction(null);
      setClosureText("");
      await loadWorkspace();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Project closure action failed.", "error");
    } finally {
      setProcessingClosure(false);
    }
  };

  const handleDownloadArtifact = async (artifact: ArtifactSlotDto) => {
    if (!artifact.id) {
      showToast("Artifact file not available for download.", "warning");
      return;
    }
    try {
      showToast(`Initiating download for ${artifact.fileName || "deliverable.pdf"}...`, "info");
      const blob = await facultyApi.downloadArtifact(artifact.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = artifact.fileName || `${artifact.slotType}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showToast("Download completed.", "success");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to download artifact deliverable.";
      showToast(msg, "error");
    }
  };

  const handleReviewArtifact = async (
    artifact: ArtifactSlotDto,
    isApproved: boolean,
    reviewerNote?: string
  ) => {
    if (!artifact.id) return;
    try {
      await facultyApi.reviewArtifact(artifact.id, {
        isApproved,
        reviewerNote,
      });
      showToast(
        isApproved
          ? `Deliverable '${artifact.slotType}' marked as Verified.`
          : `Revision requested for '${artifact.slotType}'.`,
        "success"
      );
      // Reload artifacts
      await queryClient.invalidateQueries({ queryKey: ["faculty", "team-workspace", teamId] });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit artifact review.";
      showToast(msg, "error");
    }
  };

  const handleConfirmDecision = async (
    targetTeamId: string,
    decision: ProposalDecisionType,
    remarks?: string
  ) => {
    if (decision === "endorse") {
      await facultyApi.endorseProposal(targetTeamId);
      showToast("Proposal approved & sent to Department Coordinator.", "success");
    } else if (decision === "return") {
      await facultyApi.returnProposal(targetTeamId, { remarks: remarks! });
      showToast("Proposal returned to student team for revision.", "success");
    } else if (decision === "reject") {
      await facultyApi.rejectProposal(targetTeamId, { remarks: remarks! });
      showToast("Proposal rejected. Guide assignment revoked.", "success");
    }
    await loadWorkspace();
  };

  if (isUnauthorized) {
    return (
      <div className="p-12 max-w-lg mx-auto text-center rounded-2xl bg-white border border-slate-200 mt-8 shadow-sm">
        <div className="w-12 h-12 bg-rose-100 text-rose-700 rounded-full flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-[#0F172A]">Workspace Access Restricted</h2>
        <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
          You are not authorized to view this project team&apos;s academic workspace, or the requested team record does not exist in your department mentorship portfolio.
        </p>
        <div className="mt-6">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => router.push("/faculty/teams")}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            Return to My Teams
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Sticky Workspace Header, Team Meta Ribbon & Tabs */}
      <div className="sticky top-0 z-20 -mx-2 px-2 pt-1 pb-2 bg-[#F8FAFC]/95 backdrop-blur-xs space-y-3">
        {/* Workspace Breadcrumbs & Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <button
                onClick={() => router.push("/faculty/teams")}
                className="text-xs text-slate-700 hover:text-slate-950 flex items-center gap-1 font-semibold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> My Teams
              </button>
              <span className="text-xs text-slate-400">/</span>
              <span className="text-xs font-mono font-bold text-[#0F172A]">
                {team?.teamCode || "Loading..."}
              </span>
            </div>
            <h1 className="text-xl font-bold text-[#0F172A] tracking-tight">
              {team?.title || "Project Team Workspace"}
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Dedicated academic supervision, capstone vault governance, and formulation reviews
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={loadWorkspace}
              isLoading={isLoading}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh Workspace
            </Button>
          </div>
        </div>

        {/* Team Meta Ribbon */}
        {team && (
          <div className="px-4 py-3 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              {team.teamName?.trim() && (
                <span className="text-sm font-bold text-slate-900">
                  {team.teamName.trim()}
                </span>
              )}
              <Badge variant="neutral" className="font-mono text-xs font-semibold px-2.5 py-1">
                {team.teamCode}
              </Badge>
              <Badge variant={team.status === "ActiveBuild" ? "success" : team.status === "AtRisk" ? "danger" : "warning"} dot>
                {team.status === "ActiveBuild"
                  ? "In Progress"
                  : team.status === "PendingGuide"
                    ? "With Guide"
                    : team.status === "PendingCoordinator"
                      ? "With Coordinator"
                      : team.status === "PendingHOD"
                        ? "With HOD"
                        : team.status === "ReadyForViva"
                          ? "Ready for Viva"
                          : team.status}
              </Badge>
              {team.domainTag && (
                <span className="text-xs text-slate-700 font-medium bg-slate-100 px-2.5 py-0.5 rounded-full">
                  {team.domainTag}
                </span>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-700 font-medium">
              {team.sdgCode && (
                <Badge variant="sdg" sdgNumber={parseInt(team.sdgCode.replace(/\D/g, "") || "9", 10)}>
                  {team.sdgCode}
                </Badge>
              )}
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                {team.memberCount} Students
              </span>
            </div>
          </div>
        )}

        {/* Tabs */}
        <TabBar
          ariaLabel="Faculty team workspace sections"
          activeTab={activeTab}
          onChange={setActiveTab}
          className="bg-white/80 rounded-t-xl px-1 [&_[role=tab]]:font-semibold [&_[role=tab]]:text-slate-700 [&_[role=tab]:hover]:text-slate-950 [&_[role=tab][aria-selected=true]]:text-[#047857] [&_[role=tab][aria-selected=true]]:bg-emerald-50"
          tabs={[
            { id: "overview", label: "Overview & Team" },
            { id: "phases", label: "Reviews & Grading" },
            { id: "logs", label: "Weekly Logs", count: supervisedDetail?.weeklyLogs.length ?? 0 },
            { id: "chat", label: "Team Chat", count: chatUnreadCount > 0 ? chatUnreadCount : undefined },
          ]}
        />
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={loadWorkspace}>
            Retry
          </Button>
        </div>
      )}

      {activeTab === "phases" && team && (
        <div className="space-y-6">
          <TeamPhaseReviewPanel
            teamId={team.teamId}
            members={(team.members && team.members.length > 0 ? team.members : supervisedDetail?.members) || []}
            reviewRoleMode="guide"
          />

          {team.status !== "Draft" && team.status !== "PendingGuide" && (
            <div className="pt-2 border-t border-slate-200">
              <Card>
                <CardHeader className="p-4 pb-3 border-b border-[#E2E8F0]">
                  <CardTitle className="text-sm font-bold text-[#0F172A]">
                    Project Closure &amp; Archival Readiness
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-3 text-xs">
                  {!closureReadiness ? (
                    <p className="text-slate-500">Closure readiness details are loading or unavailable.</p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                          <div className="text-slate-500">Final Report</div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {closureReadiness.finalReportAccepted ? "Accepted" : "Pending Acceptance"}
                          </div>
                        </div>
                        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                          <div className="text-slate-500">Evaluation Published</div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {closureReadiness.evaluationPublished
                              ? `Published (${closureReadiness.evaluationOutcome || "Recorded"})`
                              : "Pending Publication"}
                          </div>
                        </div>
                        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                          <div className="text-slate-500">Individual Scores</div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {closureReadiness.scoredMembersCount} / {closureReadiness.totalMembersCount} Finalized
                          </div>
                        </div>
                      </div>

                      {closureReadiness.blockingReasons.length > 0 && !closureReadiness.isClosed && (
                        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                          <strong>Blocking Conditions:</strong> {closureReadiness.blockingReasons.join(" • ")}
                        </div>
                      )}

                      {closureReadiness.isClosed && closureReadiness.existingClosure && (
                        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                          <div className="font-bold">
                            Closed on {new Date(closureReadiness.existingClosure.closedAtUtc).toLocaleDateString()} by {closureReadiness.existingClosure.closedByName}
                          </div>
                          <div className="font-mono text-[11px]">
                            Certificate Hash: {closureReadiness.existingClosure.closureCertificateHash}
                          </div>
                          <div>
                            Academic Records Generated: {closureReadiness.existingClosure.academicRecordsGenerated}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-2">
                        {!closureReadiness.isClosed ? (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!closureReadiness.canClose}
                            leftIcon={<Lock className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setClosureText("");
                              setClosureAction("close");
                            }}
                          >
                            Formally Close Project
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<Unlock className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setClosureText("");
                              setClosureAction("reopen");
                            }}
                          >
                            Reopen Closed Project
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {activeTab === "chat" && team && (
        <TeamChatPanel
          teamId={team.teamId}
          teamCode={team.teamCode}
          guideName={team.guideName || "Assigned Guide"}
        />
      )}

      {/* Tab 1: Overview */}
      {activeTab === "overview" && team && (() => {
        const rosterMembers =
          (supervisedDetail?.members && supervisedDetail.members.length > 0
            ? supervisedDetail.members
            : team.members) ?? [];
        const rawAbstract = (team.abstract || "").trim();
        const problemMatch = rawAbstract.match(/Problem Statement:\s*([\s\S]*?)(?=Proposed Solution:|$)/i);
        const solutionMatch = rawAbstract.match(/Proposed Solution:\s*([\s\S]*)$/i);
        const problemText = problemMatch?.[1]?.trim();
        const solutionText = solutionMatch?.[1]?.trim();
        const formattedStatus = String(team.status || "").replace(/([a-z])([A-Z])/g, "$1 $2");

        return (
        <div className="space-y-4">
          {team.status === "PendingGuide" && (
            <Card className="border-amber-200 bg-amber-50/50">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-bold text-[#0F172A]">
                  Proposal Waiting for Your Approval
                </CardTitle>
                <p className="text-xs text-[#64748B]">
                  Review the project abstract and team roster below, then approve, return for revision, or reject.
                </p>
              </CardHeader>
              <CardContent className="p-4 pt-2 flex flex-wrap items-center gap-2.5">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setDecisionModal({ isOpen: true, type: "endorse" })}
                  leftIcon={<CheckCircle2 className="w-4 h-4" />}
                >
                  Approve Proposal
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="border-amber-300 text-amber-800 hover:bg-amber-50"
                  onClick={() => setDecisionModal({ isOpen: true, type: "return" })}
                  leftIcon={<RotateCcw className="w-4 h-4" />}
                >
                  Return for Revision
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setDecisionModal({ isOpen: true, type: "reject" })}
                  leftIcon={<XCircle className="w-4 h-4" />}
                >
                  Reject Proposal
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Project Abstract & Synopsis */}
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="p-4 pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-bold text-[#0F172A]">
                Project Abstract &amp; Synopsis
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {problemText || solutionText ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {problemText && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Problem Statement
                      </p>
                      <p className="mt-1.5 text-xs text-[#0F172A] leading-relaxed">{problemText}</p>
                    </div>
                  )}
                  {solutionText && (
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#047857]">
                        Proposed Solution
                      </p>
                      <p className="mt-1.5 text-xs text-[#0F172A] leading-relaxed">{solutionText}</p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                  {rawAbstract || "No detailed technical synopsis submitted."}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Status & Originality Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-slate-200 shadow-xs">
              <CardContent className="p-4 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Academic Status
                </p>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-[#047857]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
                    {formattedStatus || "Active"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 pt-0.5">
                  Domain: <strong className="text-slate-700">{team.domainTag || "General"}</strong>
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-xs">
              <CardContent className="p-4 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Similarity &amp; Originality
                </p>
                {team.similarityScorePct !== undefined && team.similarityScorePct !== null ? (
                  <>
                    <p
                      className={`text-xl font-bold ${
                        team.similarityScorePct > 20 ? "text-amber-700" : "text-emerald-700"
                      }`}
                    >
                      {team.similarityScorePct}% Match
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {team.similarProjectCode
                        ? `Reference: ${team.similarProjectCode}`
                        : "Checked against institutional repository"}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-slate-800 pt-0.5">No Duplicate Match Found</p>
                    <p className="text-[11px] text-slate-500">
                      Originality check clean / not indexed against past projects.
                    </p>
                  </>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-xs">
              <CardContent className="p-4 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Supervision Activity
                </p>
                <p className="text-xs font-semibold text-slate-900 pt-0.5">
                  {supervisedDetail?.weeklyLogs.length ?? 0} Weekly Log(s) Submitted
                </p>
                {supervisedDetail?.repoUrl ? (
                  <a
                    href={supervisedDetail.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857] hover:underline"
                  >
                    Open Project Repository →
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    {team.sdgCode ? `Aligned with ${team.sdgCode}` : "Active mentorship track"}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Team Member Roster */}
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="p-4 pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-[#0F172A]">
                Team Member Roster ({rosterMembers.length})
              </CardTitle>
              <span className="text-[11px] font-medium text-slate-500">
                {team.teamCode}
              </span>
            </CardHeader>
            <CardContent className="p-4">
              {rosterMembers.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {rosterMembers.map((m) => {
                    const initials = m.fullName
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || "")
                      .join("");
                    return (
                      <button
                        key={m.userId}
                        type="button"
                        onClick={() =>
                          setSelectedMember({
                            userId: m.userId,
                            fullName: m.fullName,
                            enrollmentCode: ("enrollmentNumber" in m ? m.enrollmentNumber : m.enrollmentCode) || "Student",
                            isTeamLead: m.isTeamLead,
                            moduleResponsibility: m.moduleResponsibility,
                            skills: "skills" in m ? m.skills : undefined,
                            email: "email" in m ? m.email : undefined,
                            phoneNumber: "phoneNumber" in m ? m.phoneNumber : undefined,
                            gitHubHandle: "gitHubHandle" in m ? m.gitHubHandle : undefined,
                            departmentName: "departmentName" in m ? m.departmentName : undefined,
                            avatarUrl: "avatarUrl" in m ? m.avatarUrl : undefined,
                          })
                        }
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition hover:shadow-xs ${
                          m.isTeamLead
                            ? "border-emerald-200 bg-emerald-50/35 hover:border-emerald-300 hover:bg-emerald-50/60"
                            : "border-slate-200 bg-slate-50/60 hover:border-emerald-300 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold overflow-hidden ${
                              m.isTeamLead
                                ? "bg-[#047857] text-white"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {"avatarUrl" in m && m.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={m.avatarUrl} alt={m.fullName} className="h-full w-full object-cover" />
                            ) : (
                              initials || "ST"
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0F172A] truncate">{m.fullName}</p>
                            <p className="text-[11px] text-[#64748B] truncate font-mono">
                              {("enrollmentNumber" in m ? m.enrollmentNumber : m.enrollmentCode) || "Student"}
                              {m.moduleResponsibility ? ` • ${m.moduleResponsibility}` : ""}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            m.isTeamLead
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "bg-white text-slate-600 border border-slate-200"
                          }`}
                        >
                          {m.isTeamLead ? "Team Lead" : "Member"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">No team members listed yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
        );
      })()}

      {/* Tab: Milestones */}
      {activeTab === "milestones" && (
        <Card>
          <CardHeader className="p-4 pb-3 border-b border-[#E2E8F0]">
            <CardTitle className="text-sm font-bold text-[#0F172A]">
              Project Milestones &amp; Checkpoints
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {!supervisedDetail || supervisedDetail.milestones.length === 0 ? (
              <EmptyState
                title="No milestones submitted yet"
                description="Milestones created by the team lead will appear here for review."
              />
            ) : (
              supervisedDetail.milestones.map((m) => (
                <div key={m.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900">{m.title}</span>
                      <Badge
                        variant={
                          m.status === "Approved"
                            ? "success"
                            : m.status === "SubmittedForReview"
                              ? "info"
                              : m.status === "RevisionRequested"
                                ? "warning"
                                : "neutral"
                        }
                        size="sm"
                      >
                        {m.status}
                      </Badge>
                    </div>
                    <span className="text-slate-500 tabular-nums">
                      Target: {new Date(m.targetDateUtc).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-slate-600">{m.description}</p>
                  {m.submissionEvidenceUrl && (
                    <a
                      href={m.submissionEvidenceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-medium"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>Inspect Submitted Evidence</span>
                    </a>
                  )}
                  {m.status === "SubmittedForReview" && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setMilestoneFeedback("");
                          setMilestoneReviewTarget({ milestone: m, isApproved: true });
                        }}
                      >
                        Approve Milestone
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setMilestoneFeedback("");
                          setMilestoneReviewTarget({ milestone: m, isApproved: false });
                        }}
                      >
                        Request Revision
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab: Weekly Logs */}
      {activeTab === "logs" && (
        <Card>
          <CardHeader className="p-4 pb-3 border-b border-[#E2E8F0]">
            <CardTitle className="text-sm font-bold text-[#0F172A]">
              Weekly Progress Logbook
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {!supervisedDetail || supervisedDetail.weeklyLogs.length === 0 ? (
              <EmptyState
                title="No weekly logs submitted"
                description="Student weekly check-ins will appear here for verification."
              />
            ) : (
              supervisedDetail.weeklyLogs.map((log) => (
                <div key={log.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      Week {log.weekNumber} • {log.authorName} • {log.hoursLogged}h
                    </span>
                    <Badge variant={log.isVerified ? "success" : "info"} size="sm">
                      {log.isVerified ? "Verified" : "Pending Review"}
                    </Badge>
                  </div>
                  <p className="text-slate-700">{log.accomplishmentsSummary}</p>
                  {log.blockersSummary && <p className="text-slate-500">Blockers: {log.blockersSummary}</p>}
                  {!log.isVerified && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setLogRemarks("");
                          setLogVerifyTarget({ log, isVerified: true });
                        }}
                      >
                        Verify Log
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setLogRemarks("");
                          setLogVerifyTarget({ log, isVerified: false });
                        }}
                      >
                        Add Remarks
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab: Deliverables Vault */}
      {activeTab === "deliverables" && (
        <Card>
          <CardHeader className="p-4 pb-3 border-b border-[#E2E8F0]">
            <CardTitle className="text-sm font-bold text-[#0F172A]">
              Official Capstone 4-Slot Vault
            </CardTitle>
            <p className="text-xs text-[#64748B] mt-0.5">
              Review and attest required academic deliverables (Synopsis, MidTerm PPT, Plagiarism Report, Final Thesis)
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <DeliverableVaultTable
              artifacts={artifacts}
              isLoading={isLoading}
              onDownload={handleDownloadArtifact}
              onReview={handleReviewArtifact}
              canReview={true}
            />
          </CardContent>
        </Card>
      )}

      {/* Tab: Final Report & Project Closure */}
      {activeTab === "submission" && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="p-4 pb-3 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-[#0F172A]">
                Final Project Report Submission
              </CardTitle>
              {submission && (
                <Badge
                  variant={
                    submission.status === "Accepted"
                      ? "success"
                      : submission.status === "RevisionRequested"
                        ? "warning"
                        : "info"
                  }
                  size="sm"
                >
                  {submission.status} (v{submission.versionNumber})
                </Badge>
              )}
            </CardHeader>
            <CardContent className="p-4 space-y-3 text-xs">
              {!submission ? (
                <EmptyState
                  title="No final report submitted"
                  description="The student team has not saved or submitted a final project report yet."
                />
              ) : (
                <>
                  <div className="font-bold text-sm text-slate-900">{submission.projectTitle}</div>
                  <p className="text-slate-600 whitespace-pre-wrap">{submission.abstract}</p>
                  {submission.reportFileName && (
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="font-medium text-slate-800">{submission.reportFileName}</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                        onClick={handleDownloadSubmissionReport}
                      >
                        Download Report
                      </Button>
                    </div>
                  )}
                  {(submission.status === "Submitted" || submission.status === "Resubmitted") && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setSubmissionFeedback("");
                          setSubmissionReviewTarget({ isApproved: true });
                        }}
                      >
                        Accept Final Report
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSubmissionFeedback("");
                          setSubmissionReviewTarget({ isApproved: false });
                        }}
                      >
                        Request Revision
                      </Button>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-4 pb-3 border-b border-[#E2E8F0] flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-bold text-[#0F172A]">
                Project Closure &amp; Archival Readiness
              </CardTitle>
              {closureReadiness && (
                <Badge variant={closureReadiness.isClosed ? "success" : closureReadiness.canClose ? "info" : "warning"} size="sm">
                  {closureReadiness.isClosed ? "Formally Closed" : closureReadiness.canClose ? "Ready to Close" : "Blocked"}
                </Badge>
              )}
            </CardHeader>
            <CardContent className="p-4 space-y-3 text-xs">
              {!closureReadiness ? (
                <p className="text-slate-500">Closure readiness details are unavailable for this team stage.</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="text-slate-500">Final Report</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {closureReadiness.finalReportAccepted ? "Accepted" : "Pending Acceptance"}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="text-slate-500">Evaluation Published</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {closureReadiness.evaluationPublished
                          ? `Published (${closureReadiness.evaluationOutcome || "Recorded"})`
                          : "Pending Publication"}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="text-slate-500">Individual Scores</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {closureReadiness.scoredMembersCount} / {closureReadiness.totalMembersCount} Finalized
                      </div>
                    </div>
                  </div>

                  {closureReadiness.blockingReasons.length > 0 && !closureReadiness.isClosed && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                      <strong>Blocking Conditions:</strong> {closureReadiness.blockingReasons.join(" • ")}
                    </div>
                  )}

                  {closureReadiness.isClosed && closureReadiness.existingClosure && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                      <div className="font-bold">
                        Closed on {new Date(closureReadiness.existingClosure.closedAtUtc).toLocaleDateString()} by {closureReadiness.existingClosure.closedByName}
                      </div>
                      <div className="font-mono text-[11px]">
                        Certificate Hash: {closureReadiness.existingClosure.closureCertificateHash}
                      </div>
                      <div>
                        Academic Records Generated: {closureReadiness.existingClosure.academicRecordsGenerated}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-2">
                    {!closureReadiness.isClosed ? (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={!closureReadiness.canClose}
                        leftIcon={<Lock className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setClosureText("");
                          setClosureAction("close");
                        }}
                      >
                        Formally Close Project
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Unlock className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setClosureText("");
                          setClosureAction("reopen");
                        }}
                      >
                        Reopen Closed Project
                      </Button>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 3: Proposal Decisions */}
      {activeTab === "proposal" && team && (
        <Card>
          <CardHeader className="p-4 pb-3 border-b border-[#E2E8F0]">
            <CardTitle className="text-sm font-bold text-[#0F172A]">
              Proposal Approval &amp; Review Decisions
            </CardTitle>
            <p className="text-xs text-[#64748B] mt-0.5">
              Current Status: <strong className="text-[#0F172A]">{team.status}</strong>
            </p>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            {team.status === "PendingGuide" ? (
              <div className="space-y-4">
                <p className="text-xs text-[#475569] leading-relaxed">
                  This proposal is waiting for your faculty guide decision. You can approve it to send to the Department Coordinator, return it to the team with revision notes, or reject it.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button
                    variant="primary"
                    onClick={() => setDecisionModal({ isOpen: true, type: "endorse" })}
                    leftIcon={<CheckCircle2 className="w-4 h-4" />}
                  >
                    Approve Proposal
                  </Button>

                  <Button
                    variant="secondary"
                    className="border-amber-300 text-amber-800 hover:bg-amber-50"
                    onClick={() => setDecisionModal({ isOpen: true, type: "return" })}
                    leftIcon={<RotateCcw className="w-4 h-4" />}
                  >
                    Return for Revision
                  </Button>

                  <Button
                    variant="danger"
                    onClick={() => setDecisionModal({ isOpen: true, type: "reject" })}
                    leftIcon={<XCircle className="w-4 h-4" />}
                  >
                    Reject Proposal
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#64748B]">
                <p className="font-semibold text-[#0F172A] mb-1">
                  Proposal Decisions Closed
                </p>
                <p>
                  This proposal is currently in <strong className="text-[#0F172A]">{team.status}</strong> status. Guide approval controls are only active when a proposal is in <strong className="text-[#0F172A]">PendingGuide</strong> status.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Student Member Profile Popup Card */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Soft Faded White & Emerald Header */}
            <div className="relative bg-gradient-to-br from-emerald-50/95 via-emerald-50/35 to-white px-6 pt-6 pb-5 border-b border-emerald-100/80">
              <button
                type="button"
                aria-label="Close member profile"
                onClick={() => setSelectedMember(null)}
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-slate-400 ring-1 ring-slate-200/70 hover:text-slate-700 transition"
              >
                <XCircle className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-4 pr-8">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#047857] to-emerald-500 text-base font-bold text-white shadow-md shadow-emerald-600/20 overflow-hidden">
                  {selectedMember.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedMember.avatarUrl}
                      alt={selectedMember.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    selectedMember.fullName
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || "")
                      .join("") || "ST"
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold tracking-tight text-[#0F172A] truncate">
                      {selectedMember.fullName}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        selectedMember.isTeamLead
                          ? "bg-emerald-100/90 text-[#047857] border border-emerald-200"
                          : "bg-white text-slate-600 border border-slate-200"
                      }`}
                    >
                      {selectedMember.isTeamLead ? "Team Lead" : "Member"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-mono text-slate-500">
                    {selectedMember.enrollmentCode}
                  </p>
                </div>
              </div>
            </div>

            {/* Clean Structured Info List */}
            <div className="bg-gradient-to-b from-white via-white to-emerald-50/30 p-6 space-y-4 text-xs">
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white/95">
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-[11px] font-medium text-slate-500">Role / Module</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {selectedMember.moduleResponsibility || (selectedMember.isTeamLead ? "Team Lead & Coordination" : "Project Development")}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-[11px] font-medium text-slate-500">Department</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {selectedMember.departmentName || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-[11px] font-medium text-slate-500">Email</span>
                  <span className="font-medium text-slate-800 text-right break-all">
                    {selectedMember.email || "—"}
                  </span>
                </div>
                {selectedMember.phoneNumber && (
                  <div className="flex items-center justify-between gap-4 px-4 py-3">
                    <span className="text-[11px] font-medium text-slate-500">Phone</span>
                    <span className="font-medium text-slate-800 text-right">
                      {selectedMember.phoneNumber}
                    </span>
                  </div>
                )}
                {selectedMember.gitHubHandle && (
                  <div className="flex items-center justify-between gap-4 px-4 py-3">
                    <span className="text-[11px] font-medium text-slate-500">GitHub</span>
                    <a
                      href={
                        selectedMember.gitHubHandle.startsWith("http")
                          ? selectedMember.gitHubHandle
                          : `https://github.com/${selectedMember.gitHubHandle.replace(/^@/, "")}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#047857] hover:underline"
                    >
                      @{selectedMember.gitHubHandle.replace(/^@/, "")} →
                    </a>
                  </div>
                )}
              </div>

              {selectedMember.skills && selectedMember.skills.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Skills
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMember.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-0.5 text-[11px] font-medium text-[#047857]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSelectedMember(null);
                    setActiveTab("chat");
                  }}
                >
                  Message in Chat
                </Button>
                <Button size="sm" variant="primary" onClick={() => setSelectedMember(null)}>
                  Done
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Proposal Decision Confirmation Modal */}
      {team && (
        <ProposalDecisionModal
          isOpen={decisionModal.isOpen}
          onClose={() => setDecisionModal((prev) => ({ ...prev, isOpen: false }))}
          decisionType={decisionModal.type}
          teamId={team.teamId}
          teamCode={team.teamCode}
          onConfirm={handleConfirmDecision}
        />
      )}

      {/* Milestone Review Modal */}
      <Modal
        isOpen={Boolean(milestoneReviewTarget)}
        onClose={() => !reviewingMilestone && setMilestoneReviewTarget(null)}
        title={
          milestoneReviewTarget?.isApproved
            ? `Approve Milestone: ${milestoneReviewTarget.milestone.title}`
            : `Request Revision: ${milestoneReviewTarget?.milestone.title || ""}`
        }
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button variant="secondary" size="sm" onClick={() => setMilestoneReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={milestoneReviewTarget?.isApproved ? "primary" : "danger"}
              size="sm"
              isLoading={reviewingMilestone}
              onClick={handleConfirmMilestoneReview}
            >
              {milestoneReviewTarget?.isApproved ? "Confirm Approval" : "Send Revision Request"}
            </Button>
          </div>
        }
      >
        <Textarea
          label={milestoneReviewTarget?.isApproved ? "Approval Remarks (Optional)" : "Revision Feedback *"}
          rows={3}
          value={milestoneFeedback}
          onChange={(e) => setMilestoneFeedback(e.target.value)}
          placeholder="Enter feedback for the student team..."
        />
      </Modal>

      {/* Weekly Log Verification Modal */}
      <Modal
        isOpen={Boolean(logVerifyTarget)}
        onClose={() => !verifyingLog && setLogVerifyTarget(null)}
        title={`Week ${logVerifyTarget?.log.weekNumber || ""} Logbook Review`}
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button variant="secondary" size="sm" onClick={() => setLogVerifyTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" isLoading={verifyingLog} onClick={handleConfirmLogVerification}>
              {logVerifyTarget?.isVerified ? "Verify Log" : "Save Remarks"}
            </Button>
          </div>
        }
      >
        <Textarea
          label="Mentor Remarks (Optional)"
          rows={3}
          value={logRemarks}
          onChange={(e) => setLogRemarks(e.target.value)}
          placeholder="Add mentorship observations or guidance..."
        />
      </Modal>

      {/* Final Report Review Modal */}
      <Modal
        isOpen={Boolean(submissionReviewTarget)}
        onClose={() => !reviewingSubmission && setSubmissionReviewTarget(null)}
        title={submissionReviewTarget?.isApproved ? "Accept Final Project Report" : "Request Report Revision"}
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button variant="secondary" size="sm" onClick={() => setSubmissionReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={submissionReviewTarget?.isApproved ? "primary" : "danger"}
              size="sm"
              isLoading={reviewingSubmission}
              onClick={handleConfirmSubmissionReview}
            >
              {submissionReviewTarget?.isApproved ? "Accept Report" : "Return for Revision"}
            </Button>
          </div>
        }
      >
        <Textarea
          label={submissionReviewTarget?.isApproved ? "Acceptance Feedback (Optional)" : "Revision Feedback *"}
          rows={3}
          value={submissionFeedback}
          onChange={(e) => setSubmissionFeedback(e.target.value)}
          placeholder="Enter review notes for the student team..."
        />
      </Modal>

      {/* Project Closure / Reopen Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={Boolean(closureAction)}
        onClose={() => !processingClosure && setClosureAction(null)}
        onConfirm={handleConfirmClosureAction}
        title={closureAction === "close" ? "Formally Close & Archive Project" : "Reopen Closed Project"}
        description={
          closureAction === "close"
            ? "Closing this project generates immutable academic portfolio records for all scored team members and archives the project."
            : "Reopening this project returns it from Completed/Archived status for remediation."
        }
        confirmText={closureAction === "close" ? "Close & Archive Project" : "Reopen Project"}
        variant={closureAction === "close" ? "primary" : "warning"}
        isLoading={processingClosure}
      >
        <Textarea
          label={closureAction === "close" ? "Closure Remarks *" : "Reopen Reason *"}
          rows={3}
          value={closureText}
          onChange={(e) => setClosureText(e.target.value)}
          placeholder={closureAction === "close" ? "Final sign-off remarks..." : "Reason for reopening..."}
        />
      </ConfirmationDialog>
    </div>
  );
};
