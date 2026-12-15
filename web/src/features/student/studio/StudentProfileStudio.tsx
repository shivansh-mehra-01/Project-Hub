"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { User, Save, Plus, X, Code2, Link as LinkIcon } from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import type { StudentSocialLinkDto } from "@/lib/api/types";
import { showToast } from "@/lib/toast";
import { StudioShell } from "./StudioShell";
import {
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioErrorBanner,
  StudioProgressBar,
  StudioSkeleton,
} from "./StudioPrimitives";

export function StudentProfileStudio() {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: ["student", "dashboard"],
    queryFn: () => studentApi.getDashboard(),
  });

  const profileQuery = useQuery({
    queryKey: ["student", "profile"],
    queryFn: () => studentApi.getProfile(),
  });

  const dashboard = dashboardQuery.data;
  const profile = profileQuery.data;

  const [draft, setDraft] = useState<{
    skills?: string[];
    gitHubHandle?: string;
    phoneNumber?: string;
    bio?: string;
    socialLinks?: StudentSocialLinkDto[];
  }>({});
  const [skillInput, setSkillInput] = useState("");
  const [linkPlatform, setLinkPlatform] = useState("LinkedIn");
  const [linkUrl, setLinkUrl] = useState("");

  const skills = draft.skills ?? profile?.skills ?? [];
  const gitHubHandle = draft.gitHubHandle ?? profile?.gitHubHandle ?? "";
  const phoneNumber = draft.phoneNumber ?? profile?.phoneNumber ?? "";
  const bio = draft.bio ?? profile?.bio ?? "";
  const socialLinks = draft.socialLinks ?? profile?.socialLinks ?? [];

  const addSocialLink = () => {
    const cleanUrl = linkUrl.trim();
    if (!cleanUrl) return;
    setDraft((prev) => ({
      ...prev,
      socialLinks: [
        ...socialLinks,
        { id: `new-${Date.now()}`, platform: linkPlatform, url: cleanUrl },
      ],
    }));
    setLinkUrl("");
  };

  const removeSocialLink = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      socialLinks: socialLinks.filter((l) => l.id !== id),
    }));
  };

  const addSkill = () => {
    const clean = skillInput.trim();
    if (!clean || skills.includes(clean)) return;
    setDraft((prev) => ({ ...prev, skills: [...skills, clean] }));
    setSkillInput("");
  };

  const removeSkill = (sk: string) => {
    setDraft((prev) => ({ ...prev, skills: skills.filter((s) => s !== sk) }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await studentApi.updateProfile({
        skills,
        socialLinks,
        gitHubHandle: gitHubHandle.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        bio: bio.trim() || undefined,
      });
      showToast("Profile updated.", "success");
      queryClient.invalidateQueries({ queryKey: ["student", "profile"] });
      queryClient.invalidateQueries({ queryKey: ["student", "dashboard"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <StudioShell
      studentName={dashboard?.identity.fullName || profile?.fullName}
      usn={dashboard?.identity.usn || profile?.enrollmentCode}
      sessionName={dashboard?.activeSession?.sessionName || profile?.academicSessionName || undefined}
      allocationState={dashboard?.allocationState}
      unreadNotifications={dashboard?.unreadNotificationsCount}
    >
      {profileQuery.isLoading ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <StudioSkeleton className="h-64" />
          <StudioSkeleton className="h-64 lg:col-span-2" />
        </div>
      ) : profileQuery.isError || !profile ? (
        <StudioErrorBanner
          message="Could not load your academic profile."
          onRetry={() => profileQuery.refetch()}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left: Read-Only Institutional Identity */}
          <div className="space-y-6">
            <StudioCard className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-base font-bold text-white">
                  {profile.fullName.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {profile.fullName}
                  </h1>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {profile.enrollmentCode}
                  </p>
                </div>
              </div>

              <StudioProgressBar
                value={profile.profileCompletionPercentage}
                label="Profile Completion"
                tone={profile.profileCompletionPercentage >= 80 ? "emerald" : "indigo"}
              />

              <div className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-500">Email</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {profile.email}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Department</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {profile.departmentName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Program</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {profile.programName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Semester</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {profile.semesterName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Status</span>
                  <StudioBadge tone="emerald">{profile.academicStatus}</StudioBadge>
                </div>
              </div>
            </StudioCard>
          </div>

          {/* Right: Editable Skills & Developer Identity */}
          <div className="lg:col-span-2">
            <StudioCard>
              <form onSubmit={handleSave} className="space-y-5">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Skills & Developer Identity
                  </h2>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Technical Skills
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {skills.map((sk) => (
                      <StudioBadge key={sk} tone="indigo">
                        {sk}
                        <button
                          type="button"
                          onClick={() => removeSkill(sk)}
                          aria-label={`Remove ${sk}`}
                          className="ml-0.5 hover:text-rose-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </StudioBadge>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addSkill();
                        }
                      }}
                      placeholder="Add a skill (e.g., TypeScript, PyTorch)..."
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <StudioButton type="button" variant="secondary" onClick={addSkill}>
                      <Plus className="h-3.5 w-3.5" /> Add
                    </StudioButton>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Code2 className="h-3.5 w-3.5" /> GitHub Handle
                    </label>
                    <input
                      type="text"
                      value={gitHubHandle}
                      onChange={(e) => setDraft((p) => ({ ...p, gitHubHandle: e.target.value }))}
                      placeholder="username"
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setDraft((p) => ({ ...p, phoneNumber: e.target.value }))}
                      placeholder="+91 ..."
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Bio
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setDraft((p) => ({ ...p, bio: e.target.value }))}
                    placeholder="Share your engineering interests and preferred project roles..."
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <LinkIcon className="h-3.5 w-3.5" /> Social & Portfolio Links
                  </label>
                  <div className="mt-1.5 space-y-1.5">
                    {socialLinks.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-1.5 text-xs dark:border-slate-800"
                      >
                        <span className="truncate">
                          <strong className="text-slate-700 dark:text-slate-200">
                            {l.platform}:
                          </strong>{" "}
                          <span className="text-slate-500">{l.url}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSocialLink(l.id)}
                          aria-label={`Remove ${l.platform} link`}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <select
                      value={linkPlatform}
                      onChange={(e) => setLinkPlatform(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="Portfolio">Portfolio</option>
                      <option value="LeetCode">LeetCode</option>
                      <option value="Other">Other</option>
                    </select>
                    <input
                      type="url"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <StudioButton type="button" variant="secondary" onClick={addSocialLink}>
                      <Plus className="h-3.5 w-3.5" /> Add
                    </StudioButton>
                  </div>
                </div>

                <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
                  <StudioButton type="submit" loading={saving}>
                    <Save className="h-3.5 w-3.5" /> Save Profile
                  </StudioButton>
                </div>
              </form>
            </StudioCard>
          </div>
        </div>
      )}
    </StudioShell>
  );
}
