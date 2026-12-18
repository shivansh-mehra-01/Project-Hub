"use client";

import React from "react";
import { AlertCircle, Inbox } from "lucide-react";
import { Card } from "@/design-system/components/Card";
import { Button, type ButtonProps } from "@/design-system/components/Button";
import { Badge, type BadgeProps } from "@/design-system/components/Badge";
import { SlideOverDrawer } from "@/design-system/components/SlideOverDrawer";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "indigo" | "emerald" | "amber" | "rose" | "sky";

const TONE_TO_VARIANT: Record<BadgeTone, NonNullable<BadgeProps["variant"]>> = {
  neutral: "neutral",
  indigo: "success",
  emerald: "success",
  amber: "warning",
  rose: "danger",
  sky: "info",
};

export function StudioBadge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <Badge variant={TONE_TO_VARIANT[tone]} size="md" className={className}>
      {children}
    </Badge>
  );
}

export function statusToTone(status?: string | null): BadgeTone {
  if (!status) return "neutral";
  const s = status.toLowerCase();
  if (
    s.includes("approved") ||
    s.includes("done") ||
    s.includes("verified") ||
    s.includes("allocated") ||
    s.includes("active") ||
    s.includes("completed") ||
    s.includes("accepted")
  ) {
    return "emerald";
  }
  if (
    s.includes("pending") ||
    s.includes("review") ||
    s.includes("submitted") ||
    s.includes("requested") ||
    s.includes("inprogress") ||
    s.includes("draft")
  ) {
    return "amber";
  }
  if (
    s.includes("reject") ||
    s.includes("blocked") ||
    s.includes("overdue") ||
    s.includes("revision") ||
    s.includes("cancel")
  ) {
    return "rose";
  }
  return "sky";
}

export function StudioCard({
  children,
  className = "",
  padding = "p-5",
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
}) {
  return <Card className={cn(padding, className)}>{children}</Card>;
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function StudioButton({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  type = "button",
  className = "",
  ...rest
}: Omit<ButtonProps, "isLoading" | "size"> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  loading?: boolean;
}) {
  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      isLoading={loading}
      className={className}
      {...rest}
    >
      {children}
    </Button>
  );
}

export function StudioProgressBar({
  value,
  label,
  tone = "indigo",
}: {
  value: number;
  label?: string;
  tone?: "indigo" | "emerald" | "amber";
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const fill =
    tone === "amber" ? "bg-[#D97706]" : "bg-[#047857]";
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#475569]">{label}</span>
          <span className="font-semibold tabular-nums text-[#0F172A]">{clamped}%</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${fill}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function StudioDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  widthClass,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  widthClass?: string;
}) {
  return (
    <SlideOverDrawer
      isOpen={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      width={widthClass?.includes("xl") ? "lg" : "md"}
    >
      {children}
    </SlideOverDrawer>
  );
}

export function StudioEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#64748B] shadow-sm ring-1 ring-[#E2E8F0]">
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#475569]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StudioErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
        <span className="text-xs font-medium">{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function StudioSkeleton({ className = "h-24 w-full" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton-shimmer rounded-xl ${className}`} />;
}

export function formatStatusLabel(status?: string | null): string {
  switch (status) {
    case "ActiveBuild":
      return "In Progress";
    case "PendingGuide":
      return "With Guide";
    case "PendingCoordinator":
      return "With Coordinator";
    case "PendingHOD":
      return "With HOD";
    case "ReadyForViva":
      return "Ready for Viva";
    case "RevisionRequested":
      return "Changes Needed";
    default:
      return status || "Unknown";
  }
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1900) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
