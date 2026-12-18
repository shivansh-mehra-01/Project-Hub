"use client";

import React, { useState, useEffect, useContext } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Calendar,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Layers,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CollabexLogo } from "@/components/brand/CollabexLogo";
import { authApi, hodApi, facultyApi } from "@/lib/api";
import { prefetchRouteData } from "@/lib/api/routePrefetch";
import { formatRoleLabel } from "../components/CommandPalette";
import { useProjectHubStore } from "@/mocks/ProjectHubStore";
import { RoleType } from "@/mocks/store-types";
import { getSidebarNav, getBreadcrumbs, PUBLIC_ROUTES, RouteGuard, SidebarNavItem } from "@/navigation";
import { LogoutConfirmationModal, PendingActionsDrawer } from "@/features/platform/shared/GlobalPlatformModals";
import { useTeamFormationRealtime } from "@/lib/realtime/useTeamFormationRealtime";

export const getAvatarInitials = (name: string): string => {
  const cleaned = name.replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.|Er\.)\s+/i, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const getRoleSubtitle = (role: RoleType, isCoordinator?: boolean): string => {
  switch (role) {
    case "Student":
      return "Student Member";
    case "TeamLead":
      return "Student Lead";
    case "Faculty":
      return isCoordinator ? "Project Coordinator" : "Faculty Guide";
    case "HOD":
      return "Department HOD";
    case "CollegeAdmin":
      return "College Administrator";
    case "SuperAdmin":
      return "Super Admin";
    default:
      return formatRoleLabel(role);
  }
};

export interface HeaderConfig {
  title?: string;
  breadcrumb?: string;
  centerSlot?: React.ReactNode;
  sidebarSlot?: React.ReactNode;
}

export const DashboardHeaderContext = React.createContext<{
  header: HeaderConfig | null;
  setHeader: (config: HeaderConfig | null) => void;
}>({
  header: null,
  setHeader: () => { },
});

export const useDashboardHeader = (config?: HeaderConfig) => {
  const { setHeader } = useContext(DashboardHeaderContext);
  useEffect(() => {
    if (config?.title || config?.breadcrumb || config?.centerSlot || config?.sidebarSlot) {
      setHeader(config);
      return () => setHeader(null);
    }
  }, [config?.title, config?.breadcrumb, config?.centerSlot, config?.sidebarSlot, setHeader]);
  return { setHeader };
};

export interface AppShellProps {
  children: React.ReactNode;
  pageTitle?: string;
  breadcrumb?: string;
  headerCenterSlot?: React.ReactNode;
  sidebarSlot?: React.ReactNode;
  activeTab?: string;
}

export const AppShellContext = React.createContext<boolean>(false);

export const AppShell: React.FC<AppShellProps> = ({
  children,
  pageTitle,
  breadcrumb,
  headerCenterSlot,
  sidebarSlot,
  activeTab,
}) => {
  const isInsideShell = useContext(AppShellContext);
  const [headerConfig, setHeaderConfig] = useState<HeaderConfig | null>(null);

  // If already mounted within an outer AppShell (e.g. from DashboardLayout), pass children through cleanly
  if (isInsideShell) {
    return <>{children}</>;
  }

  return (
    <AppShellContext.Provider value={true}>
      <DashboardHeaderContext.Provider value={{ header: headerConfig, setHeader: setHeaderConfig }}>
        <React.Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
          <AppShellInner
            pageTitle={headerConfig?.title ?? pageTitle}
            breadcrumb={headerConfig?.breadcrumb ?? breadcrumb}
            headerCenterSlot={headerConfig?.centerSlot || headerCenterSlot}
            sidebarSlot={headerConfig?.sidebarSlot || sidebarSlot}
            activeTab={activeTab}
          >
            {children}
          </AppShellInner>
        </React.Suspense>
      </DashboardHeaderContext.Provider>
    </AppShellContext.Provider>
  );
};

const AppShellInner: React.FC<AppShellProps> = ({
  children,
  pageTitle,
  breadcrumb,
  headerCenterSlot,
  sidebarSlot,
  activeTab,
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { currentPersona, isAuthenticated, isLoaded, college, cycle, academicSessions, tenants, pilotRequests, teams, logout } =
    useProjectHubStore();

  const activeSessionLabel =
    academicSessions?.find((s) => s.isActive)?.label || academicSessions?.[0]?.label || "2026–2027";

  // Derive effective role from pathname for deterministic SSR hydration alignment
  const effectiveRole = (() => {
    if (pathname.startsWith("/admin") || pathname.startsWith("/platform")) return "SuperAdmin";
    if (pathname.startsWith("/college")) return "CollegeAdmin";
    if (pathname.startsWith("/hod")) return "HOD";
    if (pathname.startsWith("/coordinator") || pathname.startsWith("/faculty")) return "Faculty";
    return currentPersona.role;
  })();

  const isHodUser = currentPersona.role === "HOD";
  const isCoordinatorUser =
    currentPersona.role === "Faculty" && Boolean(currentPersona.isProjectCoordinator);
  const displayPersonaName = currentPersona?.name || "User";

  const authProfileQuery = useQuery({
    queryKey: ["auth", "me-profile"],
    queryFn: () => authApi.getProfile().catch(() => null),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
  const displayAvatarUrl = authProfileQuery.data?.avatarUrl || currentPersona?.avatarUrl || null;

  // Global real-time sync: mark all React Query caches stale on any SignalR update
  useTeamFormationRealtime(
    (evt) => {
      if (evt.eventType === "TeamChatMessage") return;
      void queryClient.invalidateQueries();
    },
    () => {
      void queryClient.invalidateQueries();
    },
    isAuthenticated
  );

  const hodDashboardCountQuery = useQuery({
    queryKey: ["shell", "hod-dashboard"],
    queryFn: () => hodApi.getDashboard().catch(() => null),
    enabled: isAuthenticated && effectiveRole === "HOD",
  });

  const facultyQueueCountQuery = useQuery({
    queryKey: ["shell", "faculty-action-queue"],
    queryFn: () => facultyApi.getActionQueue().catch(() => null),
    enabled: isAuthenticated && effectiveRole === "Faculty",
  });

  const realHodPendingCount = hodDashboardCountQuery.data
    ? (hodDashboardCountQuery.data.pendingProposals || 0) +
      (hodDashboardCountQuery.data.pendingGradeUnlocks || 0) +
      (hodDashboardCountQuery.data.pendingExceptions || 0)
    : null;
  const realFacultyPendingCount = facultyQueueCountQuery.data?.items?.length ?? null;

  const pendingHODCount = realHodPendingCount ?? 0;

  const [showNotifications, setShowNotifications] = useState(false);
  const [showCampusMenu, setShowCampusMenu] = useState(false);
  const [showHodWorkspaceMenu, setShowHodWorkspaceMenu] = useState(false);
  const [showCoordinatorWorkspaceMenu, setShowCoordinatorWorkspaceMenu] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState("Gandhi Nagar (Main)");

  // Drawer Escape key listener and body scroll lock
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowHodWorkspaceMenu(false);
        setShowCoordinatorWorkspaceMenu(false);
        if (isMobileDrawerOpen) setIsMobileDrawerOpen(false);
      }
    };

    if (isMobileDrawerOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileDrawerOpen]);

  // Enforce strictly Emerald & Charcoal theme
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("projecthub_theme");
      document.documentElement.removeAttribute("data-theme");
    }
  }, []);

  // Role-scoped notifications (strictly isolated by role & team with deep-linking paths)
  const allNotifications = (() => {
    if (effectiveRole === "Student" || effectiveRole === "TeamLead") {
      return [
        {
          id: "n-s1",
          title: "Weekly Logbook Accepted",
          time: "10 mins ago",
          desc: "Guide Prof. S. K. Verma approved Week 5 Logbook with remarks for Team 2026-CS-MIN-01.",
          path: "/student?tab=logs",
        },
        {
          id: "n-s2",
          title: "Sprint Task Due",
          time: "2 hours ago",
          desc: "Task 'ESP32 firmware OTA integration' is due tomorrow for Team 2026-CS-MIN-01.",
          path: "/student?tab=tasks",
        },
        {
          id: "n-s3",
          title: "Mid-Term Defense Scheduled",
          time: "Yesterday",
          desc: "Team 2026-CS-MIN-01 evaluation panel confirmed for May 04 at 10:30 AM (Room Lab-3).",
          path: "/student?tab=submission",
        },
      ];
    }
    if (effectiveRole === "Faculty") {
      return [
        {
          id: "n-f1",
          title: "Friday Logbook Pending",
          time: "10 mins ago",
          desc: "Shivansh Mehra submitted Week 5 Logbook for review (Team 2026-CS-MIN-01).",
          path: "/faculty",
        },
        {
          id: "n-f2",
          title: "Mid-Term Evaluation Panel",
          time: "2 hours ago",
          desc: "You are assigned to evaluate 3 Minor project teams in Lab-3.",
          path: "/faculty/evaluations",
        },
      ];
    }
    if (effectiveRole === "HOD") {
      return [
        {
          id: "n-h1",
          title: "Proposal Ready for Sign-Off",
          time: "1 hour ago",
          desc: "Team 2026-CS-MIN-03 guide allotment approved by Coordinator.",
          path: "/hod/approvals?queue=proposals",
        },
        {
          id: "n-h2",
          title: "Department Evaluation Summary Ready",
          time: "Yesterday",
          desc: "Semester project evaluations and grade summaries are ready for review.",
          path: "/hod/reports",
        },
      ];
    }
    if (effectiveRole === "CollegeAdmin") {
      return [
        {
          id: "n-c1",
          title: "Department Tracks Active",
          time: "2 hours ago",
          desc: "CSE & ECE departments have active project tracks and guide allocations.",
          path: "/college/departments",
        },
        {
          id: "n-c2",
          title: "Directory Sync Complete",
          time: "1 day ago",
          desc: "1,280 student enrollments validated for AY 2025-26 Even Sem.",
          path: "/college/settings",
        },
      ];
    }
    // SuperAdmin
    return [
      {
        id: "n-a1",
        title: "Tenant Partition Provisioned",
        time: "30 mins ago",
        desc: "SISTec Bhopal partition healthy on ap-south-1.",
        path: "/platform/colleges",
      },
      {
        id: "n-a2",
        title: "Onboarding Application Received",
        time: "3 hours ago",
        desc: "New college submitted institutional onboarding application.",
        path: "/platform/colleges?status=Pending Review",
      },
    ];
  })();

  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const unreadNotifications = allNotifications.filter((n) => !readNotificationIds.includes(n.id));
  const unreadCount = unreadNotifications.length;

  const campuses: Array<{ id: string; name: string; code: string }> = [
    { id: "campus-01", name: "Gandhi Nagar (Main)", code: "GN" },
    { id: "campus-02", name: "Ratibad Campus", code: "RB" },
  ];

  // Render static badge (matching HOD/Faculty/Student) for single-tenant CollegeAdmin unless multiple campuses are explicitly configured
  const isCollegeAdminMultiCampus = false;

  // Live badge counts dictionary passed to centralized navigation engine
  const pendingFacultyCount =
    realFacultyPendingCount ??
    teams.reduce((acc, t) => {
      const unreviewedLogs = t.weeklyLogs.filter((l) => l.guideStatus === "Pending").length;
      const isProposalPending = t.state === "PendingGuide" ? 1 : 0;
      return acc + unreviewedLogs + isProposalPending;
    }, 0);

  const liveBadgeCounts: Record<string, number> = {
    tenants: tenants.length,
    pilotRequests: pilotRequests.length,
    pendingHODCount,
    pendingFacultyCount,
  };

  // Centralized Navigation Engine: pure selectors determine strictly authorized items
  const hodWorkspaceMode: "hod" | "faculty" =
    isHodUser && pathname?.startsWith("/faculty") ? "faculty" : "hod";
  const coordinatorWorkspaceMode: "coordinator" | "faculty" =
    isCoordinatorUser && pathname?.startsWith("/coordinator") ? "coordinator" : "faculty";

  const navItems = getSidebarNav(
    isHodUser ? "HOD" : effectiveRole,
    liveBadgeCounts,
    currentPersona.isProjectCoordinator,
    hodWorkspaceMode,
    coordinatorWorkspaceMode
  );

  const breadcrumbsInfo = getBreadcrumbs(pathname, effectiveRole);
  const displayTitle = pageTitle ?? breadcrumbsInfo.pageTitle;
  const rawBreadcrumb = breadcrumb ?? breadcrumbsInfo.breadcrumb;
  const displayBreadcrumb =
    rawBreadcrumb && rawBreadcrumb !== displayTitle ? rawBreadcrumb : undefined;
  const currentActiveTab = activeTab;

  const profileHref =
    effectiveRole === "SuperAdmin"
      ? "/platform/account/profile"
      : effectiveRole === "Student" || effectiveRole === "TeamLead"
        ? "/student/profile"
        : "/account";

  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showPendingDrawer, setShowPendingDrawer] = useState(false);

  const primaryItems = navItems.filter(
    (i) => i.section !== "COORDINATOR" && i.label !== "Profile" && i.label !== "My Profile"
  );
  const coordinatorItems = navItems.filter((i) => i.section === "COORDINATOR");

  const ROOT_NAV_PATHS = new Set([
    "/student",
    "/faculty",
    "/hod",
    "/college",
    "/platform/dashboard",
  ]);

  const isNavItemActive = (item: SidebarNavItem): boolean => {
    const isProfileItem = item.label === "Profile" || item.label === "My Profile";
    if (item.href.includes("?tab=")) {
      const [basePath, qs] = item.href.split("?");
      const targetTab = new URLSearchParams(qs).get("tab");
      const currentTab = searchParams?.get("tab") || "teams";
      return pathname === basePath && currentTab === targetTab;
    }
    if (currentActiveTab === item.label || pathname === item.href) {
      return true;
    }
    if (
      !ROOT_NAV_PATHS.has(item.href) &&
      pathname.startsWith(`${item.href}/`)
    ) {
      return true;
    }
    if (
      isProfileItem &&
      (currentActiveTab === "Account" ||
        pathname === "/account" ||
        pathname === "/platform/account/profile" ||
        pathname === "/student/profile")
    ) {
      return true;
    }
    return false;
  };

  const renderNavItem = (item: SidebarNavItem) => {
    const Icon = item.icon;
    const isLogoutItem = item.label === "Logout" || item.href === "/platform/logout";
    const isActive = isNavItemActive(item);

    if (isLogoutItem) {
      return (
        <button
          key={item.label}
          type="button"
          onClick={() => setShowLogoutModal(true)}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <Icon className="h-4 w-4 shrink-0 text-rose-400" strokeWidth={1.75} />
          <span className="truncate">{item.label}</span>
        </button>
      );
    }

    return (
      <Link
        key={item.label}
        href={item.href}
        prefetch={true}
        aria-current={isActive ? "page" : undefined}
        title={isSidebarCollapsed ? item.label : undefined}
        onMouseEnter={() => {
          router.prefetch(item.href);
          prefetchRouteData(queryClient, item.href);
        }}
        onFocus={() => {
          router.prefetch(item.href);
          prefetchRouteData(queryClient, item.href);
        }}
        className={cn(
          "group flex items-center text-[13px] font-medium rounded-xl transition-all duration-150 relative select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400",
          isSidebarCollapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2",
          isActive
            ? "bg-emerald-600 text-white font-semibold shadow-xs shadow-emerald-950/30 border border-emerald-500/30"
            : "text-slate-300/90 hover:bg-white/[0.07] hover:text-white"
        )}
      >
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-150",
            isActive
              ? "bg-white/20 text-white"
              : "bg-white/[0.07] text-emerald-300/90 group-hover:bg-emerald-500/20 group-hover:text-emerald-200"
          )}
        >
          <Icon
            className="h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105"
            strokeWidth={isActive ? 2.25 : 2}
          />
        </span>
        {!isSidebarCollapsed && (
          <>
            <span className="truncate tracking-[-0.01em]">{item.label}</span>
            {item.count !== undefined && item.count > 0 && (
              <span
                className={cn(
                  "ml-auto text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full",
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-white/10 text-slate-300 border border-white/10"
                )}
              >
                {item.count}
              </span>
            )}
          </>
        )}
      </Link>
    );
  };

  const renderMobileNavItem = (item: SidebarNavItem) => {
    const Icon = item.icon;
    const isLogoutItem = item.label === "Logout" || item.href === "/platform/logout";
    const isActive = isNavItemActive(item);

    if (isLogoutItem) {
      return (
        <button
          key={item.label}
          type="button"
          onClick={() => {
            setIsMobileDrawerOpen(false);
            setShowLogoutModal(true);
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] text-xs font-medium rounded-lg text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <Icon className="h-4 w-4 shrink-0 text-rose-400" strokeWidth={1.75} />
          <span className="truncate">{item.label}</span>
        </button>
      );
    }

    return (
      <Link
        key={item.label}
        href={item.href}
        prefetch={true}
        aria-current={isActive ? "page" : undefined}
        onMouseEnter={() => {
          router.prefetch(item.href);
          prefetchRouteData(queryClient, item.href);
        }}
        onFocus={() => {
          router.prefetch(item.href);
          prefetchRouteData(queryClient, item.href);
        }}
        onClick={() => setIsMobileDrawerOpen(false)}
        className={cn(
          "group flex items-center gap-3 px-3 py-2.5 min-h-[44px] text-[13px] font-medium rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400",
          isActive
            ? "bg-emerald-600 text-white font-semibold shadow-xs shadow-emerald-950/30 border border-emerald-500/30"
            : "text-slate-300 hover:bg-white/[0.07] hover:text-white"
        )}
      >
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-150",
            isActive
              ? "bg-white/20 text-white"
              : "bg-white/[0.07] text-emerald-300/90 group-hover:bg-emerald-500/20 group-hover:text-emerald-200"
          )}
        >
          <Icon
            className="h-[18px] w-[18px] shrink-0"
            strokeWidth={isActive ? 2.25 : 2}
          />
        </span>
        <span className="truncate tracking-[-0.01em]">{item.label}</span>
        {item.count !== undefined && item.count > 0 && (
          <span
            className={cn(
              "ml-auto text-[10px] font-mono font-bold px-2 py-0.5 rounded-full",
              isActive
                ? "bg-white/20 text-white"
                : "bg-white/10 text-slate-300 border border-white/10"
            )}
          >
            {item.count}
          </span>
        )}
      </Link>
    );
  };

  // Back-Forward Cache (bfcache) protection:
  // If a protected page is restored from bfcache, re-verify the HttpOnly session in the background.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted || PUBLIC_ROUTES.includes(pathname)) return;
      authApi
        .session()
        .then((res) => {
          if (!res.authenticated) {
            logout();
            window.location.replace("/login");
          }
        })
        .catch(() => {
          logout();
          window.location.replace("/login");
        });
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [logout, pathname]);

  const isPublicRoute = PUBLIC_ROUTES.includes(pathname);

  useEffect(() => {
    if (!isPublicRoute && isLoaded && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isPublicRoute, isLoaded, isAuthenticated, router]);

  if (!isPublicRoute && (!isLoaded || !isAuthenticated)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6 text-slate-600 select-none">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 rounded-full border-2 border-emerald-700 border-t-transparent animate-spin text-emerald-700" />
          <span className="text-xs text-slate-600 font-mono">
            {isLoggingOut ? "Signing out..." : "Restoring authenticated workspace..."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas-bg">
      {/* ========================================================================= */}
      {/* 1. DESKTOP FIXED SIDEBAR (256px, Dark L-Frame Anchor)                     */}
      {/* ========================================================================= */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r border-white/[0.08] bg-[#111827] text-white fixed inset-y-0 z-30 select-none transition-all duration-200",
          isSidebarCollapsed ? "w-[76px]" : "w-64"
        )}
      >

        {/* Top-Left Brand Lockup & Multi-Campus Switcher (Locked to 56px / h-14) */}
        <div
          className={cn(
            "h-14 flex items-center border-b border-white/[0.08] relative",
            isSidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          <CollabexLogo variant="dark" size="sm" iconOnly={isSidebarCollapsed} />

          {!isSidebarCollapsed && (
            effectiveRole === "SuperAdmin" ? (
              <span className="text-[10px] font-mono text-emerald-400/90 font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                Platform
              </span>
            ) : isCollegeAdminMultiCampus ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowCampusMenu(!showCampusMenu)}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-[11px] text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title="Switch campus branch"
                >
                  <span className="font-semibold text-white">{college?.code || "SISTEC"}</span>
                  <span className="text-[10px] text-slate-400 font-mono hidden xl:inline">({selectedBranch.split(" ")[0]})</span>
                  <ChevronsUpDown
                    className="w-3 h-3 text-slate-400 shrink-0 ml-0.5"
                    strokeWidth={1.75}
                  />
                </button>

                {/* Multi-Campus Dropdown */}
                {showCampusMenu && (
                  <div className="absolute top-full right-0 mt-2 w-[216px] rounded-xl border border-white/10 bg-[#1F2937] shadow-2xl p-1.5 z-50 space-y-0.5 text-xs animate-in fade-in zoom-in-95 duration-100">
                    <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold border-b border-white/[0.08]">
                      Campus Branches
                    </div>
                    {campuses.map((branch) => (
                      <button
                        key={branch.id}
                        type="button"
                        onClick={() => {
                          setSelectedBranch(branch.name);
                          setShowCampusMenu(false);
                        }}
                        className={cn(
                          "w-full text-left px-2 py-1.5 rounded-lg flex flex-col cursor-pointer transition-colors",
                          selectedBranch === branch.name
                            ? "bg-brand-primary text-white font-semibold"
                            : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                        )}
                      >
                        <span className="text-xs truncate">{branch.name}</span>
                        <span className="text-[10px] opacity-75 font-mono">{branch.code}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span
                suppressHydrationWarning
                className="text-[10px] font-mono font-medium text-slate-400 px-1.5 py-0.5 rounded bg-white/5 border border-white/10"
              >
                {effectiveRole === "CollegeAdmin"
                  ? college?.code || "SISTEC"
                  : effectiveRole === "Student" || effectiveRole === "TeamLead"
                    ? [college?.code, currentPersona?.departmentCode].filter(Boolean).join(" • ") || "Student"
                    : [college?.code || "SISTEC", currentPersona?.departmentCode].filter(Boolean).join(" • ")}
              </span>
            ))}
        </div>

        {/* HOD Workspace Switcher Dropdown (HOD Console <-> Faculty Guide) */}
        {isHodUser && !isSidebarCollapsed && (
          <div className="px-3 pt-2.5 pb-1 relative">
            <button
              type="button"
              onClick={() => setShowHodWorkspaceMenu((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-left transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-1">
                  Workspace
                </div>
                <div className="text-xs font-semibold text-white truncate">
                  {hodWorkspaceMode === "faculty" ? "Faculty Guide" : "HOD Console"}
                </div>
              </div>
              <ChevronsUpDown className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {showHodWorkspaceMenu && (
              <div className="absolute left-3 right-3 top-full mt-1 z-50 rounded-lg bg-[#1F2937] border border-white/[0.12] shadow-xl p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowHodWorkspaceMenu(false);
                    router.push("/hod");
                  }}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer",
                    hodWorkspaceMode === "hod"
                      ? "bg-brand-primary/20 text-white"
                      : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">HOD Console</div>
                    <div className="text-[10px] text-slate-400 truncate">Department governance &amp; approvals</div>
                  </div>
                  {hodWorkspaceMode === "hod" && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHodWorkspaceMenu(false);
                    router.push("/faculty");
                  }}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer",
                    hodWorkspaceMode === "faculty"
                      ? "bg-brand-primary/20 text-white"
                      : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Faculty Guide</div>
                    <div className="text-[10px] text-slate-400 truncate">Mentored teams &amp; proposal reviews</div>
                  </div>
                  {hodWorkspaceMode === "faculty" && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Coordinator Workspace Switcher Dropdown (Faculty Guide <-> Project Coordinator) */}
        {isCoordinatorUser && !isSidebarCollapsed && (
          <div className="px-3 pt-2.5 pb-1 relative">
            <button
              type="button"
              onClick={() => setShowCoordinatorWorkspaceMenu((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-left transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-400 leading-none mb-1">
                  Workspace
                </div>
                <div className="text-xs font-semibold text-white truncate">
                  {coordinatorWorkspaceMode === "coordinator" ? "Project Coordinator" : "Faculty Guide"}
                </div>
              </div>
              <ChevronsUpDown className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {showCoordinatorWorkspaceMenu && (
              <div className="absolute left-3 right-3 top-full mt-1 z-50 rounded-lg bg-[#1F2937] border border-white/[0.12] shadow-xl p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowCoordinatorWorkspaceMenu(false);
                    router.push("/faculty");
                  }}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer",
                    coordinatorWorkspaceMode === "faculty"
                      ? "bg-brand-primary/20 text-white"
                      : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Faculty Guide</div>
                    <div className="text-[10px] text-slate-400 truncate">Mentored teams &amp; viva evaluations</div>
                  </div>
                  {coordinatorWorkspaceMode === "faculty" && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCoordinatorWorkspaceMenu(false);
                    router.push("/coordinator?tab=teams");
                  }}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer",
                    coordinatorWorkspaceMode === "coordinator"
                      ? "bg-brand-primary/20 text-white"
                      : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Project Coordinator</div>
                    <div className="text-[10px] text-slate-400 truncate">Batch allotments, plans &amp; panels</div>
                  </div>
                  {coordinatorWorkspaceMode === "coordinator" && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Navigation Tabs */}
        <nav className={cn("flex-1 py-2.5 space-y-1.5 overflow-y-auto", isSidebarCollapsed ? "px-2.5" : "px-3")}>
          {sidebarSlot ? (
            sidebarSlot
          ) : effectiveRole === "SuperAdmin" ? (
            <div className="space-y-0.5">
              {!isSidebarCollapsed && (
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                  Platform Console
                </div>
              )}
              {primaryItems.map(renderNavItem)}
            </div>
          ) : (
            <>
              {!isSidebarCollapsed && (
                <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 select-none">
                  Menu
                </div>
              )}
              {primaryItems.map(renderNavItem)}

              {coordinatorItems.length > 0 && (
                <>
                  {!isSidebarCollapsed ? (
                    <div className="pt-3 pb-1 px-2 border-t border-white/[0.06] text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400 mt-2">
                      Coordinator
                    </div>
                  ) : (
                    <div className="my-2 border-t border-white/[0.08]" />
                  )}
                  {coordinatorItems.map(renderNavItem)}
                </>
              )}
            </>
          )}
        </nav>

        {/* Unified Bottom-Left Sidebar Footer */}
        <div className={cn("border-t border-white/[0.08] bg-[#111827]", isSidebarCollapsed ? "p-2.5" : "p-3")}>
          {/* User Profile Mini Block */}
          <Link
            href={profileHref}
            className={cn(
              "mb-2 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-center hover:bg-white/[0.08] transition-colors group cursor-pointer",
              isSidebarCollapsed ? "justify-center p-2" : "px-3 py-2.5 gap-2.5",
              (pathname === "/platform/account/profile" ||
                pathname === "/account" ||
                pathname === "/student/profile") &&
              "border-brand-primary/50 bg-white/[0.08]"
            )}
            title={isSidebarCollapsed ? `${displayPersonaName} — Profile` : "My Profile & Security Settings"}
          >
            <div
              suppressHydrationWarning
              className="w-8 h-8 rounded-full bg-brand-primary/20 border border-brand-primary/40 flex items-center justify-center text-emerald-400 font-bold text-xs shrink-0 overflow-hidden"
            >
              {displayAvatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={displayAvatarUrl}
                  alt={displayPersonaName}
                  className="h-full w-full object-cover"
                />
              ) : (
                getAvatarInitials(displayPersonaName)
              )}
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p suppressHydrationWarning className="text-xs font-semibold text-white truncate group-hover:text-emerald-400 transition-colors">
                  {displayPersonaName}
                </p>
                <p suppressHydrationWarning className="text-[11px] text-slate-400 truncate">
                  {getRoleSubtitle(effectiveRole, currentPersona.isProjectCoordinator)}
                </p>
              </div>
            )}
          </Link>

          {/* Minimal Log out Action */}
          <button
            type="button"
            onClick={() => setShowLogoutModal(true)}
            title={isSidebarCollapsed ? "Log out" : undefined}
            className={cn(
              "flex w-full items-center rounded-md py-2 text-xs font-medium text-slate-400 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer",
              isSidebarCollapsed ? "justify-center px-0" : "gap-2.5 px-3"
            )}
          >
            <LogOut className="w-4 h-4 text-slate-400 shrink-0" strokeWidth={1.75} />
            {!isSidebarCollapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* 2. MAIN CANVAS WRAPPER (offset on desktop by 256px / lg:pl-64)             */}
      {/* ========================================================================= */}
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 pt-14 transition-all duration-200",
          isSidebarCollapsed ? "lg:pl-[76px]" : "lg:pl-64"
        )}
      >

        {/* Top Header (Locked to 56px / h-14 with 1px Hairline Border) */}
        <header
          className={cn(
            "h-14 border-b border-white/[0.08] bg-[#111827] fixed top-0 right-0 left-0 z-20 px-3 sm:px-6 flex items-center justify-between gap-3 select-none transition-all duration-200",
            isSidebarCollapsed ? "lg:left-[76px]" : "lg:left-64"
          )}
        >

          {/* Breadcrumb Hierarchy & Mobile Menu Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            {/* Mobile / Tablet Drawer Toggle Button (44x44px touch target) */}
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-11 w-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer mr-0.5 shrink-0"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>

            {/* Desktop Sidebar Collapse / Expand Toggle */}
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed((prev) => !prev)}
              aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>

            <CollabexLogo variant="dark" size="sm" className="lg:hidden shrink-0" />
            {displayTitle && (
              <>
                <span className="hidden sm:inline-block lg:hidden h-3.5 w-px bg-white/20" />
                <span className="text-sm font-semibold text-white tracking-tight font-heading truncate max-w-[140px] sm:max-w-[240px] md:max-w-none">
                  {displayTitle}
                </span>
              </>
            )}
            {displayBreadcrumb && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:inline" strokeWidth={2} />
                <span className="text-[13px] font-medium text-slate-300 truncate hidden md:inline">
                  {displayBreadcrumb}
                </span>
              </>
            )}
          </div>

          {/* Optional Center Slot (e.g., Student Workspace Phase Switcher) */}
          {headerCenterSlot && (
            <div className="hidden md:flex items-center justify-center shrink-0">
              {headerCenterSlot}
            </div>
          )}

          {/* Center/Right Actions: Status Pill + Notifications */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            {/* Context-Aware Dark-Mode Status Pill */}
            {effectiveRole === "SuperAdmin" ? (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white/5 border border-white/10 text-slate-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="font-mono text-[11px] tabular-nums text-slate-200">
                  Production • ap-south-1
                </span>
              </div>
            ) : effectiveRole === "CollegeAdmin" ? (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white/5 border border-white/10 text-slate-200">
                <Calendar className="w-3 h-3 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="font-mono text-[11px] tabular-nums text-slate-200">
                  AY {activeSessionLabel}
                </span>
              </div>
            ) : effectiveRole === "Student" || effectiveRole === "TeamLead" ? (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white/5 border border-white/10 text-slate-200">
                <Calendar className="w-3 h-3 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="font-mono text-[11px] tabular-nums text-slate-200">
                  {cycle.semester > 0
                    ? `${cycle.academicYear || activeSessionLabel} • Sem ${cycle.semester}`
                    : cycle.academicYear
                      ? `AY ${cycle.academicYear} • ${currentPersona.academicStatus || "Not Enrolled"}`
                      : currentPersona.academicStatus || "Session Not Configured"}
                </span>
              </div>
            ) : (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white/5 border border-white/10 text-slate-200">
                <Calendar className="w-3 h-3 text-emerald-400 shrink-0" strokeWidth={1.75} />
                <span className="font-mono text-[11px] tabular-nums text-slate-200">
                  {cycle.academicYear || "Active Session"}
                </span>
              </div>
            )}

            {/* Super Admin Quick Actions / Pending Approvals Queue */}
            {effectiveRole === "SuperAdmin" && (
              <button
                type="button"
                onClick={() => setShowPendingDrawer(true)}
                title="Pending Approvals & Onboarding Queue"
                className="relative p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Layers className="h-4 w-4" strokeWidth={1.75} />
                <span className="absolute top-2.5 right-2.5 h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              </button>
            )}

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {unreadCount > 0 && (
                  <span className="absolute top-2.5 right-2.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
              </button>

              {/* Notification Popover */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-xl border border-white/10 bg-[#1F2937] shadow-2xl p-3 z-50 space-y-2 text-white animate-in fade-in zoom-in-95 duration-100">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white font-heading">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setReadNotificationIds(allNotifications.map((n) => n.id))}
                          className="text-[10px] text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                        >
                          Mark all as read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowNotifications(false)}
                        className="text-slate-400 hover:text-white p-1 cursor-pointer"
                      >
                        <X className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-white/[0.04] max-h-64 overflow-y-auto">
                    {allNotifications.map((n) => {
                      const isRead = readNotificationIds.includes(n.id);
                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (!isRead) {
                              setReadNotificationIds((prev) => [...prev, n.id]);
                            }
                            setShowNotifications(false);
                            if (n.path) router.push(n.path);
                          }}
                          className={cn(
                            "py-2 px-1.5 rounded-lg space-y-0.5 cursor-pointer transition-colors hover:bg-white/5",
                            isRead ? "opacity-60" : "opacity-100"
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              {!isRead && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                              )}
                              <span className="text-xs font-semibold text-white">{n.title}</span>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">{n.time}</span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-tight pl-3">{n.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area (Protected by Centralized RouteGuard, Responsive Container) */}
        <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 max-w-[1440px] w-full mx-auto">
          <div key={pathname} className="animate-tab-enter space-y-6">
            <RouteGuard>{children}</RouteGuard>
          </div>
        </main>
      </div>

      {/* ========================================================================= */}
      {/* 3. MOBILE SLIDE-OVER NAVIGATION DRAWER (< 1024px)                         */}
      {/* ========================================================================= */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-hidden="true"
          />

          {/* Slide-Over Drawer Panel */}
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation drawer"
            className="relative w-72 max-w-[calc(100vw-3rem)] bg-[#111827] text-white flex flex-col h-full shadow-2xl z-10 border-r border-white/10 animate-in slide-in-from-left duration-200 select-none"
          >
            {/* Drawer Header (56px / h-14) */}
            <div className="h-14 flex items-center justify-between px-4 border-b border-white/[0.08]">
              <CollabexLogo variant="dark" size="sm" />
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="h-11 w-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Role & User Context Banner (links to profile) */}
            <Link
              href={profileHref}
              onClick={() => setIsMobileDrawerOpen(false)}
              className="px-4 py-3 bg-white/[0.03] border-b border-white/[0.06] flex items-center justify-between hover:bg-white/[0.06] transition-colors"
            >
              <div className="min-w-0 pr-2">
                <p suppressHydrationWarning className="text-xs font-semibold text-white truncate">{displayPersonaName}</p>
                <p suppressHydrationWarning className="text-[10px] text-slate-400 font-mono truncate">
                  {getRoleSubtitle(effectiveRole, currentPersona.isProjectCoordinator)}
                </p>
              </div>
              <div
                suppressHydrationWarning
                className="w-7 h-7 rounded-full bg-brand-primary/20 border border-brand-primary/40 flex items-center justify-center text-emerald-400 font-bold text-xs font-mono shrink-0 overflow-hidden"
              >
                {displayAvatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={displayAvatarUrl}
                    alt={displayPersonaName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getAvatarInitials(displayPersonaName)
                )}
              </div>
            </Link>

            {/* Mobile HOD Workspace Switcher Dropdown */}
            {isHodUser && (
              <div className="px-3 pt-3 pb-1 relative">
                <button
                  type="button"
                  onClick={() => setShowHodWorkspaceMenu((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium text-slate-400 leading-none mb-1">
                      Workspace
                    </div>
                    <div className="text-xs font-semibold text-white truncate">
                      {hodWorkspaceMode === "faculty" ? "Faculty Guide" : "HOD Console"}
                    </div>
                  </div>
                  <ChevronsUpDown className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {showHodWorkspaceMenu && (
                  <div className="mt-1 rounded-lg bg-[#1F2937] border border-white/[0.12] shadow-xl p-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowHodWorkspaceMenu(false);
                        setIsMobileDrawerOpen(false);
                        router.push("/hod");
                      }}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer",
                        hodWorkspaceMode === "hod"
                          ? "bg-brand-primary/20 text-white"
                          : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                      )}
                    >
                      <span className="text-xs font-semibold">HOD Console</span>
                      {hodWorkspaceMode === "hod" && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowHodWorkspaceMenu(false);
                        setIsMobileDrawerOpen(false);
                        router.push("/faculty");
                      }}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer",
                        hodWorkspaceMode === "faculty"
                          ? "bg-brand-primary/20 text-white"
                          : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                      )}
                    >
                      <span className="text-xs font-semibold">Faculty Guide</span>
                      {hodWorkspaceMode === "faculty" && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Navigation Tabs */}
            <nav className="flex-1 px-3 py-3 space-y-2 overflow-y-auto">
              {sidebarSlot ? (
                <div onClick={() => setIsMobileDrawerOpen(false)}>
                  {sidebarSlot}
                </div>
              ) : effectiveRole === "SuperAdmin" ? (
                <div className="space-y-0.5">
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                    Platform Console
                  </div>
                  {primaryItems.map(renderMobileNavItem)}
                </div>
              ) : (
                <>
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                    Menu
                  </div>
                  {primaryItems.map(renderMobileNavItem)}

                  {coordinatorItems.length > 0 && (
                    <>
                      <div className="pt-3 pb-1 px-2 border-t border-white/[0.06] text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400 mt-2">
                        Coordinator
                      </div>
                      {coordinatorItems.map(renderMobileNavItem)}
                    </>
                  )}
                </>
              )}
            </nav>

            {/* Drawer Footer with Logout Button */}
            <div className="p-3 border-t border-white/[0.08] bg-[#111827]">
              <button
                type="button"
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  setShowLogoutModal(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 min-h-[44px] text-xs font-medium text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Log out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Global Logout Confirmation Modal */}
      <LogoutConfirmationModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        isSuperAdmin={effectiveRole === "SuperAdmin"}
        onConfirm={() => {
          setIsLoggingOut(true);
          setShowLogoutModal(false);
          logout();
          router.replace("/login");
        }}
      />

      <PendingActionsDrawer
        isOpen={showPendingDrawer}
        onClose={() => setShowPendingDrawer(false)}
        onNavigate={(path) => {
          setShowPendingDrawer(false);
          router.push(path);
        }}
      />
    </div>
  );
};
