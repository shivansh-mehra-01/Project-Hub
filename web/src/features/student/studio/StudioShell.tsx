"use client";

import React from "react";

/**
 * Passthrough wrapper: AppShell already provides the sidebar, topbar,
 * breadcrumbs, notifications, and logout in the original design system.
 */
export function StudioShell({
  children,
}: {
  children: React.ReactNode;
  studentName?: string;
  usn?: string;
  sessionName?: string;
  allocationState?: string;
  unreadNotifications?: number;
  realtimeConnected?: boolean;
  headerActions?: React.ReactNode;
}) {
  return <div className="space-y-6">{children}</div>;
}
