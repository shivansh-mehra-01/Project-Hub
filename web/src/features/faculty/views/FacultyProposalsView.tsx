"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { facultyApi } from "@/lib/api/facultyApi";
import { ProjectProposalDto } from "@/lib/api/types";
import { ProposalReviewDrawer } from "../components/ProposalReviewDrawer";
import {
  ProposalDecisionModal,
  ProposalDecisionType,
} from "../components/ProposalDecisionModal";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { PageHeader } from "@/design-system/patterns/PageHeader";
import { TabBar } from "@/design-system/patterns/TabBar";
import { PageErrorState } from "@/design-system/patterns/PageStates";
import { showToast } from "@/lib/toast";
import {
  FileText,
  Users,
  CheckCircle2,
  RotateCcw,
  XCircle,
  Eye,
  ShieldCheck,
  Layers,
  Target,
  Lightbulb,
  GraduationCap,
} from "lucide-react";

export const FacultyProposalsView: React.FC = () => {
  const [proposals, setProposals] = useState<ProjectProposalDto[]>([]);
  const [guideRequests, setGuideRequests] = useState<
    Awaited<ReturnType<typeof facultyApi.getGuideRequests>>
  >([]);
  const [guideBusyId, setGuideBusyId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("PendingGuide");
  const [inspectingProposal, setInspectingProposal] = useState<ProjectProposalDto | null>(null);

  const [decisionModal, setDecisionModal] = useState<{
    isOpen: boolean;
    type: ProposalDecisionType;
    teamId: string;
    teamCode: string;
  }>({
    isOpen: false,
    type: "endorse",
    teamId: "",
    teamCode: "",
  });

  const loadProposals = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [teamsRes, reqsRes] = await Promise.allSettled([
        facultyApi.getMentoredTeams(),
        facultyApi.getGuideRequests(),
      ]);
      if (teamsRes.status === "fulfilled") {
        setProposals(teamsRes.value);
      } else {
        throw teamsRes.reason;
      }
      if (reqsRes.status === "fulfilled") {
        setGuideRequests(reqsRes.value);
      } else {
        setGuideRequests([]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load project proposals.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleRespondGuideRequest = async (teamId: string, accept: boolean) => {
    setGuideBusyId(teamId);
    try {
      await facultyApi.respondToGuideRequest(teamId, { accept });
      showToast(
        accept
          ? "Guide request accepted. HOD/Coordinator can now confirm the team directly."
          : "Guide request declined.",
        accept ? "success" : "info"
      );
      await loadProposals();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to respond to guide request.", "error");
    } finally {
      setGuideBusyId(null);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProposals();
  }, [loadProposals]);

  const filteredProposals = useMemo(() => {
    if (statusFilter === "ALL") return proposals;
    return proposals.filter((p) => p.status === statusFilter);
  }, [proposals, statusFilter]);

  const handleOpenDecision = (teamId: string, teamCode: string, type: ProposalDecisionType) => {
    setDecisionModal({
      isOpen: true,
      type,
      teamId,
      teamCode,
    });
  };

  const handleConfirmDecision = async (
    teamId: string,
    decision: ProposalDecisionType,
    remarks?: string
  ) => {
    if (decision === "endorse") {
      await facultyApi.endorseProposal(teamId);
      showToast("Proposal endorsed & forwarded to Department Coordinator.", "success");
    } else if (decision === "return") {
      await facultyApi.returnProposal(teamId, { remarks: remarks! });
      showToast("Proposal returned to student team for revision.", "success");
    } else if (decision === "reject") {
      await facultyApi.rejectProposal(teamId, { remarks: remarks! });
      showToast("Proposal rejected. Guide assignment revoked.", "success");
    }
    setInspectingProposal(null);
    await loadProposals();
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Proposals"
        description="Review, endorse, return, or reject mentored student project proposals."
      />

      <PageErrorState error={error} onRetry={loadProposals} />

      <TabBar
        ariaLabel="Proposal status filter"
        activeTab={statusFilter}
        onChange={setStatusFilter}
        tabs={[
          {
            id: "PendingGuide",
            label: "Awaiting Endorsement",
            icon: <ShieldCheck className="h-4 w-4" />,
            count: proposals.filter((p) => p.status === "PendingGuide").length,
          },
          {
            id: "GuideRequests",
            label: "Guide Requests",
            icon: <Users className="h-4 w-4" />,
            count: guideRequests.length,
          },
          {
            id: "PendingCoordinator",
            label: "Under Coordinator Review",
            icon: <Layers className="h-4 w-4" />,
            count: proposals.filter((p) => p.status === "PendingCoordinator").length,
          },
          {
            id: "Draft",
            label: "Draft / Returned",
            icon: <RotateCcw className="h-4 w-4" />,
            count: proposals.filter((p) => p.status === "Draft").length,
          },
          {
            id: "ALL",
            label: "All Proposals",
            icon: <FileText className="h-4 w-4" />,
            count: proposals.length,
          },
        ]}
      />

      {statusFilter === "GuideRequests" ? (
        isLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-36 bg-slate-100 rounded-xl animate-pulse border border-slate-200" />
            ))}
          </div>
        ) : guideRequests.length > 0 ? (
          <div className="space-y-4">
            {guideRequests.map((req) => (
              <Card key={req.teamId} className="hover:border-slate-300 transition-colors">
                <CardHeader className="p-5 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral" className="font-mono text-xs">
                        {req.teamCode}
                      </Badge>
                      <Badge variant={req.guidePreferenceStatus === "Accepted" ? "success" : "warning"} dot>
                        {req.guidePreferenceStatus === "Accepted" ? "Pre-Approved by You" : "Guide Requested"}
                      </Badge>
                      <Badge variant="info">{req.teamStatus}</Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      {req.domainTag && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">
                          {req.domainTag}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {req.memberCount}/{req.maxTeamSize} Students
                      </span>
                    </div>
                  </div>
                  <CardTitle className="text-base font-bold text-[#0F172A]">{req.title}</CardTitle>
                </CardHeader>
                <CardContent className="p-5 pt-0 pb-3 text-xs text-[#475569] space-y-1">
                  <p>
                    Team Lead: <strong>{req.leadName}</strong>
                    {req.trackName ? ` • ${req.trackName}` : ""}
                  </p>
                  {req.remarks && <p className="italic">Student note: &ldquo;{req.remarks}&rdquo;</p>}
                </CardContent>
                <CardFooter className="p-5 pt-3 border-t border-[#F1F5F9] flex flex-wrap items-center justify-end gap-2">
                  {req.guidePreferenceStatus === "Requested" ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={guideBusyId === req.teamId}
                        onClick={() => handleRespondGuideRequest(req.teamId, false)}
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1" /> Decline
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        isLoading={guideBusyId === req.teamId}
                        onClick={() => handleRespondGuideRequest(req.teamId, true)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Accept as Guide
                      </Button>
                    </>
                  ) : (
                    <span className="text-xs font-medium text-emerald-700">
                      Accepted — waiting for HOD/Coordinator team confirmation.
                    </span>
                  )}
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-xs">
            <img
              src="/images/empty-proposals.jpg"
              alt="No guide requests"
              className="h-36 w-auto object-contain"
            />
            <h3 className="mt-3 text-base font-bold text-[#0F172A]">No Guide Requests</h3>
            <p className="mt-1 max-w-sm text-xs text-[#64748B]">
              There are currently no pending guide preference requests from student teams.
            </p>
          </div>
        )
      ) : null}

      {/* Proposals List */}
      {statusFilter !== "GuideRequests" && (isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-slate-100 rounded-xl animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : filteredProposals.length > 0 ? (
        <div className="space-y-4">
          {filteredProposals.map((prop) => {
            const isPending = prop.status === "PendingGuide";
            const rawAbs = prop.abstract || "";
            const psMatch = rawAbs.match(/Problem Statement:\s*([\s\S]*?)(?=Proposed Solution:|$)/i);
            const solMatch = rawAbs.match(/Proposed Solution:\s*([\s\S]*)/i);
            const teamLead = prop.members?.find((m) => m.isTeamLead);

            return (
              <div
                key={prop.teamId}
                className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-sm transition hover:border-slate-400/80 hover:shadow-md"
              >
                <div className="p-5 space-y-4">
                  {/* Top Row: Icon + Code + Status + Domain/SDG/Team */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {prop.teamCode}
                          </span>
                          <Badge variant={isPending ? "warning" : "info"} dot>
                            {prop.status}
                          </Badge>
                          {prop.trackName && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                              <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                              {prop.trackName}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-[#0F172A]">
                          {prop.title}
                        </h3>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {prop.domainTag && (
                        <span className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {prop.domainTag}
                        </span>
                      )}
                      {prop.sdgCode && (
                        <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
                          {prop.sdgCode}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A]">
                        <Users className="h-3.5 w-3.5 text-[#047857]" />
                        {prop.memberCount} Students
                      </span>
                    </div>
                  </div>

                  {/* Structured Problem Statement & Proposed Solution */}
                  {psMatch || solMatch ? (
                    <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/90 p-4 sm:grid-cols-2">
                      {psMatch?.[1]?.trim() && (
                        <div className="flex items-start gap-2.5">
                          <Target className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                          <div className="text-[13px] leading-relaxed text-slate-700">
                            <span className="block font-semibold text-[#047857]">
                              Problem Statement
                            </span>
                            <p className="mt-0.5 line-clamp-3">{psMatch[1].trim()}</p>
                          </div>
                        </div>
                      )}
                      {solMatch?.[1]?.trim() && (
                        <div className="flex items-start gap-2.5">
                          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                          <div className="text-[13px] leading-relaxed text-slate-700">
                            <span className="block font-semibold text-[#047857]">
                              Proposed Solution
                            </span>
                            <p className="mt-0.5 line-clamp-3">{solMatch[1].trim()}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 text-[13px] leading-relaxed text-slate-700">
                      {rawAbs || "No abstract provided."}
                    </p>
                  )}

                  {/* Team Members Strip */}
                  {prop.members && prop.members.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-medium text-slate-500">Team:</span>
                      {prop.members.map((m) => (
                        <span
                          key={m.userId}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            m.isTeamLead
                              ? "border-emerald-200 bg-emerald-50 text-[#047857]"
                              : "border-slate-200 bg-white text-slate-700"
                          }`}
                        >
                          {m.fullName}
                          {m.isTeamLead && (
                            <span className="text-[10px] font-bold uppercase text-[#047857]">
                              Lead
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
                    {teamLead && (
                      <span>
                        Team Lead: <strong className="text-[#0F172A]">{teamLead.fullName}</strong>
                      </span>
                    )}
                    {prop.similarityScorePct !== undefined && prop.similarityScorePct !== null && (
                      <span>
                        Similarity Overlap:{" "}
                        <strong
                          className={
                            prop.similarityScorePct > 20 ? "text-amber-700" : "text-[#047857]"
                          }
                        >
                          {prop.similarityScorePct}%
                        </strong>
                      </span>
                    )}
                    {!teamLead &&
                      (prop.similarityScorePct === undefined || prop.similarityScorePct === null) && (
                        <span>Status: {prop.status}</span>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setInspectingProposal(prop)}
                      leftIcon={<Eye className="w-3.5 h-3.5" />}
                    >
                      Inspect Dossier
                    </Button>

                    {isPending && (
                      <>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleOpenDecision(prop.teamId, prop.teamCode, "reject")}
                          leftIcon={<XCircle className="w-3.5 h-3.5" />}
                        >
                          Reject
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          className="border-amber-300 text-amber-800 hover:bg-amber-50"
                          onClick={() => handleOpenDecision(prop.teamId, prop.teamCode, "return")}
                          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                        >
                          Return
                        </Button>

                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleOpenDecision(prop.teamId, prop.teamCode, "endorse")}
                          leftIcon={<CheckCircle2 className="w-4 h-4" />}
                        >
                          Endorse
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center shadow-xs">
          <img
            src="/images/empty-proposals.jpg"
            alt="No proposals in this queue"
            className="h-36 w-auto object-contain"
          />
          <h3 className="mt-3 text-base font-bold text-[#0F172A]">No Proposals in this Queue</h3>
          <p className="mt-1 max-w-sm text-xs text-[#64748B]">
            {statusFilter === "PendingGuide"
              ? "There are currently no proposals awaiting your endorsement."
              : statusFilter === "PendingCoordinator"
                ? "No proposals are currently under coordinator review."
                : statusFilter === "Draft"
                  ? "No draft or returned proposals found."
                  : "No project proposals have been assigned to you yet."}
          </p>
        </div>
      ))}

      {/* Dossier Drawer */}
      <ProposalReviewDrawer
        isOpen={Boolean(inspectingProposal)}
        onClose={() => setInspectingProposal(null)}
        proposal={inspectingProposal}
        onEndorse={(teamId) => handleOpenDecision(teamId, inspectingProposal?.teamCode || "Team", "endorse")}
        onReturn={(teamId) => handleOpenDecision(teamId, inspectingProposal?.teamCode || "Team", "return")}
        onReject={(teamId) => handleOpenDecision(teamId, inspectingProposal?.teamCode || "Team", "reject")}
      />

      {/* Decision Modal */}
      <ProposalDecisionModal
        isOpen={decisionModal.isOpen}
        onClose={() => setDecisionModal((prev) => ({ ...prev, isOpen: false }))}
        decisionType={decisionModal.type}
        teamId={decisionModal.teamId}
        teamCode={decisionModal.teamCode}
        onConfirm={handleConfirmDecision}
      />
    </div>
  );
};
