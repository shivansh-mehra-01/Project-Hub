"use client";

import React from "react";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";
import { Button } from "../components/Button";
import { Modal } from "../components/Modal";
import { Skeleton } from "../components/Skeleton";
import { cn } from "@/lib/utils";

export interface PageLoadingStateProps {
  message?: string;
  className?: string;
}

export const PageLoadingState: React.FC<PageLoadingStateProps> = ({
  message = "Loading workspace data...",
  className,
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={message}
    className={cn("space-y-5 animate-tab-enter", className)}
  >
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-2">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>
      <Skeleton className="h-9 w-28 rounded-lg" />
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-14" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>

    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-7 w-24 rounded-lg" />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3.5">
          <div className="space-y-1.5 flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-7 w-20 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  </div>
);

export interface PageErrorStateProps {
  error: string | null | undefined;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export const PageErrorState: React.FC<PageErrorStateProps> = ({
  error,
  onRetry,
  retryLabel = "Retry",
  className,
}) => {
  if (!error) return null;
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800",
        className
      )}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5 sm:mt-0" strokeWidth={1.75} />
        <span className="leading-relaxed">{error}</span>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry} className="shrink-0">
          {retryLabel}
        </Button>
      )}
    </div>
  );
};

export interface ConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "primary" | "danger" | "warning";
  isLoading?: boolean;
  children?: React.ReactNode;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "primary",
  isLoading = false,
  children,
}) => {
  const iconConfig = {
    primary: <Info className="h-5 w-5 text-emerald-600 shrink-0" />,
    warning: <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />,
    danger: <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />,
  }[variant];

  const buttonVariant = variant === "danger" ? "danger" : "primary";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          {iconConfig}
          <span className="text-sm font-bold text-[#0F172A]">{title}</span>
        </div>
      }
      description={description}
      maxWidth="md"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={buttonVariant}
            size="sm"
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {confirmText}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {description && (
          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{description}</p>
        )}
        {children && <div className="text-xs text-[#475569]">{children}</div>}
      </div>
    </Modal>
  );
};
