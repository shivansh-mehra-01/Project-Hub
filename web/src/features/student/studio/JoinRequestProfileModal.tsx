"use client";

import React from "react";
import { createPortal } from "react-dom";
import { Check, ExternalLink, Mail, Sparkles, UserCheck, X } from "lucide-react";
import type { TeamJoinRequestDto } from "@/lib/api/types";
import { StudioBadge, StudioButton, formatShortDate } from "./StudioPrimitives";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function JoinRequestProfileModal({
  request,
  busy = false,
  onClose,
  onRespond,
}: {
  request: TeamJoinRequestDto | null;
  busy?: boolean;
  onClose: () => void;
  onRespond?: (requestId: string, accept: boolean) => void;
}) {
  if (!request || typeof document === "undefined") return null;

  const ghHandle = request.studentGitHubHandle?.replace(/^@/, "").trim();

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner + Avatar */}
        <div className="relative bg-gradient-to-r from-[#047857] to-[#065F46] px-6 pt-6 pb-12 text-white">
          <button
            type="button"
            aria-label="Close applicant profile"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 rounded-full bg-white/15 p-1.5 text-white transition hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100/90">
            Applicant Profile
          </p>
          <p className="mt-0.5 text-xs text-emerald-50/90">
            Applied {formatShortDate(request.createdAtUtc)}
          </p>
        </div>

        <div className="px-6 pb-6">
          {/* Avatar + Identity */}
          <div className="-mt-9 flex items-end gap-3.5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-emerald-100 text-lg font-bold text-[#047857] shadow-md">
              {getInitials(request.studentName)}
            </div>
            <div className="min-w-0 pb-1">
              <h3 className="truncate text-base font-bold text-[#0F172A]">
                {request.studentName}
              </h3>
              <p className="font-mono text-xs text-[#64748B]">{request.studentUsn}</p>
            </div>
          </div>

          {/* Basic Details */}
          <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                <UserCheck className="h-3.5 w-3.5 text-[#047857]" /> Desired Role
              </span>
              <StudioBadge tone="indigo">{request.desiredRole || "Member"}</StudioBadge>
            </div>

            {request.studentEmail && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <Mail className="h-3.5 w-3.5 text-[#047857]" /> Email
                </span>
                <span className="truncate font-medium text-[#0F172A]">{request.studentEmail}</span>
              </div>
            )}

            {ghHandle && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <ExternalLink className="h-3.5 w-3.5 text-[#047857]" /> GitHub
                </span>
                <a
                  href={`https://github.com/${ghHandle}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[#047857] hover:underline"
                >
                  @{ghHandle} ↗
                </a>
              </div>
            )}
          </div>

          {/* Skills */}
          <div className="mt-4">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              <Sparkles className="h-3.5 w-3.5 text-[#047857]" /> Skills
            </p>
            {request.studentSkills && request.studentSkills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {request.studentSkills.map((sk) => (
                  <StudioBadge key={sk} tone="emerald">
                    {sk}
                  </StudioBadge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No skills added in profile yet.</p>
            )}
          </div>

          {/* Message */}
          {request.message && (
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Message
              </span>
              <p className="mt-0.5 italic">&ldquo;{request.message}&rdquo;</p>
            </div>
          )}

          {/* Actions */}
          {request.status === "Pending" && onRespond && (
            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <StudioButton
                size="sm"
                variant="secondary"
                loading={busy}
                onClick={() => onRespond(request.id, false)}
              >
                <X className="h-3.5 w-3.5" /> Decline
              </StudioButton>
              <StudioButton
                size="sm"
                loading={busy}
                onClick={() => onRespond(request.id, true)}
              >
                <Check className="h-3.5 w-3.5" /> Accept to Team
              </StudioButton>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
