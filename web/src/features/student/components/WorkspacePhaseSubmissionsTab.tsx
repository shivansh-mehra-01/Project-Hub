"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Upload,
} from "lucide-react";
import { Card, CardContent } from "@/design-system/components/Card";
import { Badge } from "@/design-system/components/Badge";
import { Button } from "@/design-system/components/Button";
import { dynamicEvalApi, TeamPhaseStatusDto } from "@/lib/api/dynamicEvalApi";
import { showToast } from "@/lib/toast";

export const WorkspacePhaseSubmissionsTab: React.FC = () => {
  const [phases, setPhases] = useState<TeamPhaseStatusDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingPhaseId, setUploadingPhaseId] = useState<string | null>(null);

  const loadPhases = useCallback(async () => {
    try {
      setLoading(true);
      const data = await dynamicEvalApi.getStudentPhases();
      setPhases(data || []);
    } catch {
      setPhases([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPhases();
  }, [loadPhases]);

  const handleFileChange = async (phaseId: string, file?: File | null) => {
    if (!file) return;
    try {
      setUploadingPhaseId(phaseId);
      await dynamicEvalApi.submitPhaseDeliverable(phaseId, file);
      showToast("Deliverable uploaded for guide review.", "success");
      await loadPhases();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast(msg || "Could not upload deliverable.", "error");
    } finally {
      setUploadingPhaseId(null);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          Loading submission phases...
        </CardContent>
      </Card>
    );
  }

  if (phases.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-slate-500">
          No evaluation phases configured for your track yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {phases.map((phase, idx) => {
        const prevPhase = idx > 0 ? phases[idx - 1] : null;
        const prevPending =
          prevPhase?.requiresDeliverable && prevPhase.submission?.status !== "Approved";
        const sub = phase.submission;
        const status = sub?.status || "Pending";

        return (
          <Card key={phase.phaseId} className="border-slate-200 bg-white">
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {phase.orderIndex}
                  </span>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">{phase.name}</h4>
                    <p className="text-xs text-slate-500">
                      Evaluated by: {phase.evaluatorType === "VivaPanel" ? "Viva Panel" : "Faculty Guide"} ·{" "}
                      {phase.maxMarks} Marks
                    </p>
                  </div>
                </div>
                {phase.requiresDeliverable ? (
                  <Badge
                    variant={
                      status === "Approved"
                        ? "success"
                        : status === "RevisionRequested"
                        ? "warning"
                        : status === "Submitted"
                        ? "info"
                        : "neutral"
                    }
                    size="sm"
                  >
                    {status === "RevisionRequested" ? "Revision Requested" : status}
                  </Badge>
                ) : (
                  <Badge variant="neutral" size="sm">No Upload Required</Badge>
                )}
              </div>

              {prevPending && phase.requiresDeliverable && status === "Pending" && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Note: Phase {prevPhase?.orderIndex} deliverable is not approved yet. You can still upload ahead of time.
                  </span>
                </div>
              )}

              {phase.requiresDeliverable && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="space-y-1 text-xs">
                    <div className="font-medium text-slate-800 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      <span>{phase.deliverableLabel || "Required Document"}</span>
                      <span className="text-slate-400 uppercase font-mono">
                        ({phase.allowedFileTypes})
                      </span>
                    </div>
                    {sub ? (
                      <div className="text-slate-600">
                        Uploaded: <span className="font-medium">{sub.fileName}</span> by {sub.submittedByName} ·{" "}
                        {new Date(sub.submittedAtUtc).toLocaleDateString()}
                      </div>
                    ) : (
                      <div className="text-slate-500">No file uploaded yet.</div>
                    )}
                    {sub?.reviewerRemarks && (
                      <div
                        className={`mt-1 px-2.5 py-1.5 rounded border ${
                          status === "Approved"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : "bg-amber-50 border-amber-200 text-amber-900"
                        }`}
                      >
                        Guide note: {sub.reviewerRemarks}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {sub && (
                      <a
                        href={dynamicEvalApi.downloadSubmissionUrl(sub.id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button variant="secondary" size="sm">
                          <Download className="w-3.5 h-3.5 mr-1" />
                          View
                        </Button>
                      </a>
                    )}
                    {status !== "Approved" && (
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-semibold hover:opacity-90 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingPhaseId === phase.phaseId
                          ? "Uploading..."
                          : sub
                          ? "Replace File"
                          : "Upload File"}
                        <input
                          type="file"
                          className="hidden"
                          accept={phase.allowedFileTypes
                            .split(",")
                            .map((ext) => `.${ext.trim()}`)
                            .join(",")}
                          disabled={uploadingPhaseId === phase.phaseId}
                          onChange={(e) => void handleFileChange(phase.phaseId, e.target.files?.[0])}
                        />
                      </label>
                    )}
                    {status === "Approved" && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        Verified
                      </span>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
