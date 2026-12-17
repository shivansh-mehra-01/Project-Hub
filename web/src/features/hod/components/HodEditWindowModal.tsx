"use client";

import React, { useState, useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { Modal } from "@/design-system/components/Modal";
import { Button } from "@/design-system/components/Button";
import { Input } from "@/design-system/components/Input";
import { Select } from "@/design-system/components/Select";
import { hodApi, CollegeTrackDto, FacultyWorkloadDto } from "@/lib/api";

interface HodEditWindowModalProps {
  track: CollegeTrackDto | null;
  faculty: FacultyWorkloadDto[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export const HodEditWindowModal: React.FC<HodEditWindowModalProps> = ({
  track,
  faculty,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [coordinatorUserId, setCoordinatorUserId] = useState("");
  const [minTeamSize, setMinTeamSize] = useState(2);
  const [maxTeamSize, setMaxTeamSize] = useState(4);
  const [registrationOpens, setRegistrationOpens] = useState("");
  const [proposalDeadline, setProposalDeadline] = useState("");
  const [finalDeadline, setFinalDeadline] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (track && isOpen) {
      setCoordinatorUserId(track.coordinatorUserId || "");
      setMinTeamSize(track.minTeamSize ?? 2);
      setMaxTeamSize(track.maxTeamSize ?? 4);
      setRegistrationOpens(toDateInput(track.registrationOpensUtc));
      setProposalDeadline(toDateInput(track.proposalDeadlineUtc));
      setFinalDeadline(toDateInput(track.finalSubmissionDeadlineUtc));
      setError(null);
    }
  }, [track, isOpen]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!track) return;

    if (faculty.length > 0 && !coordinatorUserId) {
      setError("Please select a Project Coordinator.");
      return;
    }

    if (!Number.isInteger(minTeamSize) || minTeamSize < 2) {
      setError("Min team size must be at least 2 members.");
      return;
    }
    if (!Number.isInteger(maxTeamSize) || maxTeamSize < minTeamSize) {
      setError("Max team size must be greater than or equal to min team size.");
      return;
    }
    if (maxTeamSize > 10) {
      setError("Max team size cannot exceed 10 members.");
      return;
    }

    if (!registrationOpens) {
      setError("Registration Opens date is required.");
      return;
    }
    if (!proposalDeadline) {
      setError("Proposal Deadline date is required.");
      return;
    }
    if (proposalDeadline <= registrationOpens) {
      setError("Proposal Deadline must be after Registration Opens date.");
      return;
    }
    if (finalDeadline && finalDeadline < proposalDeadline) {
      setError("Final Submission date must be on or after Proposal Deadline.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await hodApi.updateTrack(track.id, {
        coordinatorUserId: coordinatorUserId || undefined,
        minTeamSize,
        maxTeamSize,
        registrationOpensUtc: registrationOpens
          ? new Date(`${registrationOpens}T00:00:00`).toISOString()
          : undefined,
        proposalDeadlineUtc: proposalDeadline
          ? new Date(`${proposalDeadline}T23:59:59`).toISOString()
          : undefined,
        finalSubmissionDeadlineUtc: finalDeadline
          ? new Date(`${finalDeadline}T23:59:59`).toISOString()
          : undefined,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update project window.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Rules & Deadlines"
      size="md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Select
          label="Project Coordinator"
          value={coordinatorUserId}
          onChange={(e) => setCoordinatorUserId(e.target.value)}
        >
          <option value="">Unassigned</option>
          {faculty.map((f) => (
            <option key={f.facultyId} value={f.facultyId}>
              {f.fullName}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Min Team Size"
            type="number"
            min={1}
            max={10}
            value={minTeamSize}
            onChange={(e) => setMinTeamSize(Number(e.target.value))}
          />
          <Input
            label="Max Team Size"
            type="number"
            min={1}
            max={10}
            value={maxTeamSize}
            onChange={(e) => setMaxTeamSize(Number(e.target.value))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Registration Opens"
            type="date"
            value={registrationOpens}
            onChange={(e) => setRegistrationOpens(e.target.value)}
          />
          <Input
            label="Proposal Deadline"
            type="date"
            value={proposalDeadline}
            onChange={(e) => setProposalDeadline(e.target.value)}
          />
          <Input
            label="Final Submission"
            type="date"
            value={finalDeadline}
            onChange={(e) => setFinalDeadline(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" isLoading={saving}>
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
};
