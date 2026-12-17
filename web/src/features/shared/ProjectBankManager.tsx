"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  Plus,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/design-system/components/Button";
import { Badge } from "@/design-system/components/Badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/design-system/components/Card";
import { Input } from "@/design-system/components/Input";
import { Textarea } from "@/design-system/components/Textarea";
import { Modal } from "@/design-system/components/Modal";
import { SearchableSelect } from "@/design-system/components/SearchableSelect";
import { SdgMultiSelect } from "@/design-system/components/SdgMultiSelect";
import { EmptyState } from "@/design-system/patterns/EmptyState";
import { PREDEFINED_DOMAINS, formatSdgLabel } from "@/features/shared/projectIdeaCatalog";
import { coordinatorApi } from "@/lib/api";
import { BulkIdeaPreviewResponse, ProjectIdeaItemDto } from "@/lib/api/types";
import { showToast } from "@/lib/toast";

interface ProjectBankManagerProps {
  trackId?: string;
  defaultAuthorLabel?: string;
}

export const ProjectBankManager: React.FC<ProjectBankManagerProps> = ({
  trackId,
  defaultAuthorLabel = "Department",
}) => {
  const [projectIdeas, setProjectIdeas] = useState<ProjectIdeaItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [isAddIdeaOpen, setIsAddIdeaOpen] = useState(false);
  const [newIdeaTitle, setNewIdeaTitle] = useState("");
  const [newIdeaProblem, setNewIdeaProblem] = useState("");
  const [newIdeaSolution, setNewIdeaSolution] = useState("");
  const [newIdeaDomain, setNewIdeaDomain] = useState("");
  const [newIdeaPrimarySdg, setNewIdeaPrimarySdg] = useState("");
  const [newIdeaSecondarySdgs, setNewIdeaSecondarySdgs] = useState<string[]>([]);
  const [savingIdea, setSavingIdea] = useState(false);

  const ideaExcelInputRef = useRef<HTMLInputElement>(null);
  const [isBulkIdeaOpen, setIsBulkIdeaOpen] = useState(false);
  const [bulkPreview, setBulkPreview] = useState<BulkIdeaPreviewResponse | null>(null);
  const [bulkPreviewLoading, setBulkPreviewLoading] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const [revisionIdea, setRevisionIdea] = useState<ProjectIdeaItemDto | null>(null);
  const [revisionRemarks, setRevisionRemarks] = useState("");

  const loadIdeas = useCallback(async () => {
    try {
      setLoading(true);
      const res = await coordinatorApi.getProjectIdeas(trackId || undefined);
      setProjectIdeas(res || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load project bank.", "error");
    } finally {
      setLoading(false);
    }
  }, [trackId]);

  useEffect(() => {
    void loadIdeas();
  }, [loadIdeas]);

  const handleAddApprovedIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIdeaTitle.trim() || !newIdeaProblem.trim() || !newIdeaSolution.trim() || !newIdeaDomain) {
      showToast("Title, problem statement, proposed solution, and domain are required.", "error");
      return;
    }
    setSavingIdea(true);
    try {
      const sdgList = Array.from(new Set([newIdeaPrimarySdg, ...newIdeaSecondarySdgs].filter(Boolean)));
      await coordinatorApi.addExistingProjectIdea({
        academicTrackId: trackId || undefined,
        title: newIdeaTitle.trim(),
        problemStatement: newIdeaProblem.trim(),
        proposedSolution: newIdeaSolution.trim(),
        domainTag: newIdeaDomain,
        sdgCode: sdgList.join(", ") || undefined,
      });
      showToast("Pre-approved project idea added to Project Bank.", "success");
      setIsAddIdeaOpen(false);
      setNewIdeaTitle("");
      setNewIdeaProblem("");
      setNewIdeaSolution("");
      setNewIdeaDomain("");
      setNewIdeaPrimarySdg("");
      setNewIdeaSecondarySdgs([]);
      await loadIdeas();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save idea.", "error");
    } finally {
      setSavingIdea(false);
    }
  };

  const handleDownloadIdeaTemplate = async () => {
    try {
      const blob = await coordinatorApi.downloadProjectIdeasTemplateBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ProjectBank_Ideas_Template.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast("Could not download template.", "error");
    }
  };

  const handleIdeaExcelSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBulkError(null);
    setBulkPreviewLoading(true);
    try {
      const preview = await coordinatorApi.previewBulkProjectIdeas(file, trackId || undefined);
      setBulkPreview(preview);
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : "Failed to parse Excel file.");
      setBulkPreview(null);
    } finally {
      setBulkPreviewLoading(false);
    }
  };

  const handleConfirmBulkIdeaImport = async () => {
    if (!bulkPreview) return;
    const validRows = bulkPreview.rows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      showToast("No valid rows to import.", "warning");
      return;
    }
    setBulkImporting(true);
    try {
      const res = await coordinatorApi.bulkImportProjectIdeas({
        academicTrackId: trackId || undefined,
        ideas: validRows.map((r) => ({
          title: r.title,
          problemStatement: r.problemStatement,
          proposedSolution: r.proposedSolution,
          domainTag: r.domainTag,
          sdgCode: r.sdgCode || undefined,
          secondarySdgCodes: r.secondarySdgCodes?.length ? r.secondarySdgCodes : undefined,
        })),
      });
      showToast(`Imported ${res.length} project idea(s) into Project Bank.`, "success");
      setIsBulkIdeaOpen(false);
      setBulkPreview(null);
      await loadIdeas();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Bulk import failed.", "error");
    } finally {
      setBulkImporting(false);
    }
  };

  const handleApproveIdea = async (ideaId: string) => {
    try {
      await coordinatorApi.reviewProjectIdea(ideaId, { isApproved: true });
      showToast("Student idea approved! They can now form a team for it.", "success");
      await loadIdeas();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not approve idea.", "error");
    }
  };

  const handleRequestIdeaRevision = async () => {
    if (!revisionIdea || revisionRemarks.trim().length < 5) {
      showToast("Please provide revision remarks (min 5 chars).", "warning");
      return;
    }
    try {
      await coordinatorApi.reviewProjectIdea(revisionIdea.id, {
        isApproved: false,
        remarks: revisionRemarks.trim(),
      });
      showToast("Revision requested. Student notified.", "info");
      setRevisionIdea(null);
      setRevisionRemarks("");
      await loadIdeas();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not return idea.", "error");
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-base">Project Bank &amp; Idea Approvals</CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Add pre-approved project statements or review student-proposed ideas.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<UploadCloud className="h-3.5 w-3.5" />}
              onClick={() => {
                setBulkPreview(null);
                setBulkError(null);
                setIsBulkIdeaOpen(true);
              }}
            >
              Bulk Upload (Excel)
            </Button>
            <Button
              size="sm"
              variant="primary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsAddIdeaOpen(true)}
            >
              Add Approved Idea
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading Project Bank...</div>
          ) : projectIdeas.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No project ideas yet"
                description="Add pre-approved ideas for students to choose from, or review ideas submitted by students."
              />
            </div>
          ) : (
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Idea</th>
                  <th className="py-2.5 px-4 font-semibold">Source</th>
                  <th className="py-2.5 px-4 font-semibold">Submitted By</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {projectIdeas.map((idea) => (
                  <tr key={idea.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-semibold text-slate-900">{idea.title}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{idea.abstract}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {idea.domainTag} {idea.sdgCode ? `• ${idea.sdgCode}` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="neutral" size="sm">
                        {idea.source === "Existing" ? "Project Bank" : "Student Idea"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{idea.submittedByName || defaultAuthorLabel}</td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          idea.status === "Approved"
                            ? "success"
                            : idea.status === "PendingApproval"
                            ? "warning"
                            : "danger"
                        }
                        size="sm"
                      >
                        {idea.status === "PendingApproval"
                          ? "Pending Approval"
                          : idea.status === "RevisionRequested"
                          ? "Revision Requested"
                          : idea.claimedByTeamId
                          ? "Claimed by Team"
                          : "Approved"}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {idea.status === "PendingApproval" ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleApproveIdea(idea.id)}
                            leftIcon={<CheckCircle2 className="h-3 w-3" />}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setRevisionIdea(idea);
                              setRevisionRemarks("");
                            }}
                            leftIcon={<RotateCcw className="h-3 w-3" />}
                          >
                            Request Revision
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {idea.claimedByTeamId ? "In Team Formation" : "Available"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Add Pre-Approved Project Idea Modal */}
      <Modal
        isOpen={isAddIdeaOpen}
        onClose={() => setIsAddIdeaOpen(false)}
        title="Add Pre-Approved Project Idea"
        size="lg"
      >
        <form onSubmit={handleAddApprovedIdea} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Project Title *</label>
            <Input
              required
              value={newIdeaTitle}
              onChange={(e) => setNewIdeaTitle(e.target.value)}
              placeholder="e.g., Smart Campus Energy Optimizer"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <SearchableSelect
              label="Domain *"
              required
              value={newIdeaDomain}
              onChange={(val) => setNewIdeaDomain(val)}
              placeholder="Select domain..."
              options={PREDEFINED_DOMAINS}
            />
            <SdgMultiSelect
              label="SDG Alignment (Optional)"
              primarySdg={newIdeaPrimarySdg}
              secondarySdgs={newIdeaSecondarySdgs}
              onChange={(p, s) => {
                setNewIdeaPrimarySdg(p);
                setNewIdeaSecondarySdgs(s);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Problem Statement *</label>
            <Textarea
              rows={3}
              required
              value={newIdeaProblem}
              onChange={(e) => setNewIdeaProblem(e.target.value)}
              placeholder="Describe the core real-world problem..."
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Proposed Solution *</label>
            <Textarea
              rows={3}
              required
              value={newIdeaSolution}
              onChange={(e) => setNewIdeaSolution(e.target.value)}
              placeholder="Describe expected architecture, approach, and deliverables..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setIsAddIdeaOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={savingIdea}>
              Save to Project Bank
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Upload Excel Modal */}
      <Modal
        isOpen={isBulkIdeaOpen}
        onClose={() => setIsBulkIdeaOpen(false)}
        title="Bulk Upload Project Ideas (Excel)"
        size="xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-emerald-700 shrink-0" />
              <div>
                <p className="font-semibold text-slate-900">1. Download Excel Template</p>
                <p className="text-[11px] text-slate-500">
                  Columns: Title, Problem Statement, Proposed Solution, Domain, SDG (Optional).
                </p>
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={handleDownloadIdeaTemplate} leftIcon={<Download className="h-3.5 w-3.5" />}>
              Download Template
            </Button>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-6 text-center">
            <input
              ref={ideaExcelInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleIdeaExcelSelected}
            />
            <UploadCloud className="h-7 w-7 text-emerald-700 mb-2" />
            <p className="text-xs font-semibold text-slate-900">2. Upload Filled Excel (.xlsx)</p>
            <p className="text-[11px] text-slate-500 mt-0.5 mb-3">
              We will validate every row before importing into the Project Bank.
            </p>
            <Button
              size="sm"
              variant="primary"
              isLoading={bulkPreviewLoading}
              onClick={() => ideaExcelInputRef.current?.click()}
            >
              Choose Excel File
            </Button>
            {bulkError && <p className="mt-2 text-xs text-rose-600">{bulkError}</p>}
          </div>

          {bulkPreview && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  Preview ({bulkPreview.validRows} valid, {bulkPreview.invalidRows} invalid)
                </span>
              </div>
              <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Title</th>
                      <th className="py-2 px-3">Domain</th>
                      <th className="py-2 px-3">SDG</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkPreview.rows.map((r) => (
                      <tr key={r.rowNumber} className={r.isValid ? "" : "bg-rose-50/60"}>
                        <td className="py-1.5 px-3 font-mono">{r.rowNumber}</td>
                        <td className="py-1.5 px-3 font-medium text-slate-900">{r.title}</td>
                        <td className="py-1.5 px-3">{r.domainTag}</td>
                        <td className="py-1.5 px-3">{r.sdgCode ? formatSdgLabel(r.sdgCode) : "—"}</td>
                        <td className="py-1.5 px-3">
                          {r.isValid ? (
                            <span className="text-emerald-700 font-semibold">Valid</span>
                          ) : (
                            <span className="text-rose-700">{r.errors?.join("; ") || "Invalid row"}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={() => setIsBulkIdeaOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              isLoading={bulkImporting}
              disabled={!bulkPreview || bulkPreview.validRows === 0}
              onClick={handleConfirmBulkIdeaImport}
            >
              Import {bulkPreview?.validRows || 0} Valid Idea(s)
            </Button>
          </div>
        </div>
      </Modal>

      {/* Request Idea Revision Modal */}
      <Modal
        isOpen={Boolean(revisionIdea)}
        onClose={() => setRevisionIdea(null)}
        title={`Request Revision: ${revisionIdea?.title || ""}`}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Revision Remarks *</label>
            <Textarea
              rows={3}
              value={revisionRemarks}
              onChange={(e) => setRevisionRemarks(e.target.value)}
              placeholder="Explain what the student needs to refine..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="secondary" onClick={() => setRevisionIdea(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleRequestIdeaRevision}>
              Send Revision Request
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};
