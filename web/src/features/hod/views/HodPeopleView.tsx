"use client";

import React, { useState } from "react";
import { GraduationCap, Users } from "lucide-react";
import { useDashboardHeader } from "@/design-system/patterns/AppShell";
import { HodStudentsView } from "./HodStudentsView";
import { HodFacultyView } from "./HodFacultyView";

export interface HodPeopleViewProps {
  defaultTab?: "students" | "faculty";
}

export const HodPeopleView: React.FC<HodPeopleViewProps> = ({ defaultTab = "students" }) => {
  const [activeTab, setActiveTab] = useState<"students" | "faculty">(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (tab === "students" || tab === "faculty") return tab;
    }
    return defaultTab;
  });

  useDashboardHeader({
    title: "Students & Faculty",
    breadcrumb:
      activeTab === "students"
        ? "HOD Console • Students & Faculty • Students"
        : "HOD Console • Students & Faculty • Faculty & Guides",
  });

  const handleTabChange = (tab: "students" | "faculty") => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 border-b border-slate-200 select-none">
        <button
          type="button"
          onClick={() => handleTabChange("students")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === "students"
              ? "border-brand-primary text-brand-primary"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <GraduationCap className="h-4 w-4" />
          <span>Students &amp; Enrollment</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange("faculty")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === "faculty"
              ? "border-brand-primary text-brand-primary"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Faculty &amp; Guides</span>
        </button>
      </div>

      {activeTab === "students" ? (
        <HodStudentsView embedded />
      ) : (
        <HodFacultyView embedded />
      )}
    </div>
  );
};
