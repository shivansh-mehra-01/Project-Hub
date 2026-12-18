"use client";

import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  User,
  Save,
  Plus,
  X,
  Code2,
  Link2,
  Mail,
  Calendar,
  GraduationCap,
  FileText,
  Eye,
  Search,
  Camera,
  CheckCircle2,
  Users,
  ArrowRight,
  Trash2,
  ExternalLink,
  Hexagon,
  Phone,
  Sparkles,
} from "lucide-react";
import { studentApi } from "@/lib/api/studentApi";
import type { StudentSocialLinkDto } from "@/lib/api/types";
import { showToast } from "@/lib/toast";
import { StudioShell } from "./StudioShell";
import {
  StudioBadge,
  StudioButton,
  StudioErrorBanner,
  StudioSkeleton,
} from "./StudioPrimitives";

type ProfileSection = "overview" | "basic" | "skills" | "about" | "links";

export function StudentProfileStudio() {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [activeSection, setActiveSection] = useState<ProfileSection>("overview");
  const [previewOpen, setPreviewOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const skillInputRef = useRef<HTMLInputElement | null>(null);
  const bioInputRef = useRef<HTMLTextAreaElement | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);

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
    avatarUrl?: string | null;
  }>({});
  const [skillInput, setSkillInput] = useState("");
  const [linkPlatform, setLinkPlatform] = useState("LinkedIn");
  const [linkUrl, setLinkUrl] = useState("");

  const skills = draft.skills ?? profile?.skills ?? [];
  const gitHubHandle = draft.gitHubHandle ?? profile?.gitHubHandle ?? "";
  const phoneNumber = draft.phoneNumber ?? profile?.phoneNumber ?? "";
  const bio = draft.bio ?? profile?.bio ?? "";
  const socialLinks = draft.socialLinks ?? profile?.socialLinks ?? [];
  const avatarUrl =
    draft.avatarUrl !== undefined ? draft.avatarUrl : (profile?.avatarUrl ?? null);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file (PNG, JPG, WebP).", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSize = 256;
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.84);
        setDraft((prev) => ({ ...prev, avatarUrl: compressed }));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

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

  const addSkill = (val?: string) => {
    const clean = (val ?? skillInput).trim();
    if (!clean || skills.some((s) => s.toLowerCase() === clean.toLowerCase())) return;
    setDraft((prev) => ({ ...prev, skills: [...skills, clean] }));
    if (val === undefined) setSkillInput("");
  };

  const removeSkill = (sk: string) => {
    setDraft((prev) => ({ ...prev, skills: skills.filter((s) => s !== sk) }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      await studentApi.updateProfile({
        skills,
        socialLinks,
        gitHubHandle: gitHubHandle.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        bio: bio.trim() || undefined,
        avatarUrl: draft.avatarUrl !== undefined ? draft.avatarUrl || "" : undefined,
      });
      showToast("Profile updated.", "success");
      queryClient.invalidateQueries({ queryKey: ["student", "profile"] });
      queryClient.invalidateQueries({ queryKey: ["student", "dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["auth", "me-profile"] });
      queryClient.invalidateQueries({ queryKey: ["team-chat-participants"] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save profile.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteProfileClick = () => {
    setActiveSection("overview");
    if (!avatarUrl) {
      fileInputRef.current?.click();
    } else if (skills.length === 0) {
      skillInputRef.current?.focus();
    } else if (!bio.trim()) {
      bioInputRef.current?.focus();
    } else {
      linkInputRef.current?.focus();
    }
  };

  const showSection = (sec: ProfileSection) =>
    activeSection === "overview" || activeSection === sec;

  // Live completion score (20% each: institutional identity, photo, skills, bio, links/contact)
  const hasIdentity = Boolean(
    profile?.fullName && profile?.enrollmentCode && profile?.academicStatus === "Active"
  );
  const hasPhoto = Boolean(avatarUrl);
  const hasSkills = skills.length > 0;
  const hasBio = Boolean(bio.trim());
  const hasContactOrLink = Boolean(
    phoneNumber.trim() || gitHubHandle.trim() || socialLinks.length > 0
  );
  const pct =
    (hasIdentity ? 20 : 0) +
    (hasPhoto ? 20 : 0) +
    (hasSkills ? 20 : 0) +
    (hasBio ? 20 : 0) +
    (hasContactOrLink ? 20 : 0);

  const nextMissingStep = !hasPhoto
    ? "Add Photo"
    : !hasSkills
      ? "Add Skills"
      : !hasBio
        ? "Add Bio"
        : !hasContactOrLink
          ? "Add Link / Phone"
          : null;

  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (pct / 100) * ringCircumference;

  return (
    <StudioShell
      studentName={dashboard?.identity.fullName || profile?.fullName}
      usn={dashboard?.identity.usn || profile?.enrollmentCode}
      sessionName={
        dashboard?.activeSession?.sessionName || profile?.academicSessionName || undefined
      }
      allocationState={dashboard?.allocationState}
      unreadNotifications={dashboard?.unreadNotificationsCount}
    >
      {profileQuery.isLoading ? (
        <div className="space-y-6">
          <StudioSkeleton className="h-32" />
          <div className="grid gap-6 lg:grid-cols-12">
            <StudioSkeleton className="h-72 lg:col-span-3" />
            <StudioSkeleton className="h-96 lg:col-span-9" />
          </div>
        </div>
      ) : profileQuery.isError || !profile ? (
        <StudioErrorBanner
          message="Could not load your academic profile."
          onRetry={() => profileQuery.refetch()}
        />
      ) : (
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Top Hero Card */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-xs">
            {/* Soft Emerald Accent Wave on Right */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-linear-to-l from-emerald-50/90 via-emerald-50/40 to-transparent"
            />
            <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              {/* Left: Photo + Identity */}
              <div className="flex flex-wrap items-center gap-5">
                <div className="relative shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={profile.fullName}
                      className="h-20 w-20 rounded-2xl border-2 border-white object-cover shadow-sm ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-linear-to-br from-[#047857] to-[#059669] text-3xl font-bold text-white shadow-sm">
                      {profile.fullName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload profile photo"
                    className="absolute -right-1.5 -bottom-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#0F172A] text-white shadow-xs transition hover:bg-[#047857]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, avatarUrl: "" }))}
                      title="Remove profile photo"
                      className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-rose-500 text-white shadow-xs transition hover:bg-rose-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                      {profile.fullName}
                    </h1>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#047857]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
                      {profile.academicStatus}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#64748B]">
                    <span className="font-mono text-slate-700">{profile.enrollmentCode}</span>
                    {"  •  "}
                    {profile.departmentName}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-0.5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {profile.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {profile.semesterName}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Circular Completion Ring + CTA */}
              <div className="flex items-center gap-4">
                <div className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center">
                  <svg className="h-[72px] w-[72px] -rotate-90" viewBox="0 0 72 72">
                    <circle
                      cx="36"
                      cy="36"
                      r={ringRadius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="6"
                    />
                    <circle
                      cx="36"
                      cy="36"
                      r={ringRadius}
                      fill="none"
                      stroke="#047857"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-500 ease-out"
                    />
                  </svg>
                  <span className="absolute text-sm font-bold text-[#0F172A]">{pct}%</span>
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-[#0F172A]">
                    {pct === 100 ? "Profile Complete!" : "Profile Completion"}
                  </p>
                  <p className="max-w-[240px] text-xs leading-snug text-[#64748B]">
                    {pct === 100
                      ? "Your developer profile is 100% ready for team matching."
                      : "Complete your profile to get better team match recommendations."}
                  </p>
                  {nextMissingStep ? (
                    <button
                      type="button"
                      onClick={handleCompleteProfileClick}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 px-3 py-1 text-xs font-semibold text-[#047857] transition hover:bg-emerald-200/80"
                    >
                      {nextMissingStep} <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 px-3 py-1 text-xs font-semibold text-[#047857]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> All Set
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main 2-Column Body */}
          <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* Left 3 Columns: Sidebar Nav + Team-Matching Readiness */}
            <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs lg:col-span-3">
              <nav className="space-y-1">
                {[
                  { id: "overview" as const, label: "Profile Overview", Icon: User },
                  { id: "basic" as const, label: "Basic Details", Icon: Hexagon },
                  { id: "skills" as const, label: "Skills", Icon: Code2 },
                  { id: "about" as const, label: "About & Interests", Icon: FileText },
                  { id: "links" as const, label: "Links & Contact", Icon: Link2 },
                ].map(({ id, label, Icon }) => {
                  const isActive = activeSection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveSection(id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] transition ${
                        isActive
                          ? "bg-emerald-50 font-semibold text-[#047857]"
                          : "font-medium text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? "text-[#047857]" : "text-slate-400"
                        }`}
                      />
                      {label}
                    </button>
                  );
                })}
              </nav>

              {/* Team-Matching Readiness Box */}
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                  <Users className="h-4 w-4 text-[#047857]" />
                  Team-Matching Readiness
                </div>
                <div className="mt-3 space-y-2.5 text-xs">
                  {[
                    { label: "Profile photo added", done: Boolean(avatarUrl) },
                    { label: "Technical skills listed", done: skills.length > 0 },
                    { label: "Bio / interests added", done: Boolean(bio.trim()) },
                    {
                      label: "At least one social link",
                      done: Boolean(socialLinks.length > 0 || gitHubHandle.trim()),
                    },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      {item.done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                      ) : (
                        <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300 bg-white" />
                      )}
                      <span className={item.done ? "font-medium text-[#0F172A]" : "text-slate-600"}>
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 9 Columns: Header + Section Cards */}
            <form onSubmit={handleSave} className="space-y-4 lg:col-span-9">
              {/* Top Action Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">Profile Overview</h2>
                  <p className="text-xs text-[#64748B]">
                    Keep your developer profile updated to get discovered by team leaders.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <StudioButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPreviewOpen(true)}
                  >
                    <Eye className="h-3.5 w-3.5" /> Preview Card
                  </StudioButton>
                  <StudioButton type="submit" size="sm" loading={saving}>
                    <Save className="h-3.5 w-3.5" /> Save Changes
                  </StudioButton>
                </div>
              </div>

              {/* 1. Basic Details */}
              {showSection("basic") && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="grid gap-5 md:grid-cols-12">
                    <div className="flex items-start gap-3 md:col-span-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                        <GraduationCap className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#0F172A]">Basic Details</h3>
                        <p className="mt-0.5 text-xs leading-snug text-[#64748B]">
                          Your academic and institutional information.
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3 md:col-span-8">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Department
                        </label>
                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A]">
                          {profile.departmentName || "—"}
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Program
                        </label>
                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A]">
                          {profile.programName || "—"}
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Semester
                        </label>
                        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A]">
                          {profile.semesterName || "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Technical Skills */}
              {showSection("skills") && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="grid gap-5 md:grid-cols-12">
                    <div className="flex items-start gap-3 md:col-span-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                        <Code2 className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#0F172A]">Technical Skills</h3>
                        <p className="mt-0.5 text-xs leading-snug text-[#64748B]">
                          Add the technologies, tools, and frameworks you work with.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 md:col-span-8">
                      {skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {skills.map((sk) => (
                            <span
                              key={sk}
                              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#047857]"
                            >
                              {sk}
                              <button
                                type="button"
                                onClick={() => removeSkill(sk)}
                                aria-label={`Remove ${sk}`}
                                className="rounded-full p-0.5 hover:bg-emerald-200/60 hover:text-rose-600"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            ref={skillInputRef}
                            type="text"
                            value={skillInput}
                            onChange={(e) => setSkillInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addSkill();
                              }
                            }}
                            placeholder="Add a skill (e.g., TypeScript, PyTorch, Docker...)"
                            className="w-full rounded-xl border border-slate-300/90 bg-white py-2.5 pr-3.5 pl-9 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                          />
                        </div>
                        <StudioButton type="button" variant="secondary" onClick={() => addSkill()}>
                          <Plus className="h-3.5 w-3.5" /> Add
                        </StudioButton>
                      </div>

                      {/* Quick Suggestions */}
                      {(() => {
                        const suggestions = [
                          "React",
                          "Next.js",
                          "Node.js",
                          "Python",
                          "TypeScript",
                          "PostgreSQL",
                          "Docker",
                        ].filter((s) => !skills.some((ex) => ex.toLowerCase() === s.toLowerCase()));
                        if (suggestions.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                              <Sparkles className="h-3 w-3 text-[#047857]" /> Suggested:
                            </span>
                            {suggestions.slice(0, 5).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => addSkill(s)}
                                className="rounded-full border border-slate-200 bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-[#047857] hover:bg-emerald-50 hover:text-[#047857]"
                              >
                                + {s}
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. About & Interests */}
              {showSection("about") && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="grid gap-5 md:grid-cols-12">
                    <div className="flex items-start gap-3 md:col-span-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#0F172A]">
                          About &amp; Interests
                        </h3>
                        <p className="mt-0.5 text-xs leading-snug text-[#64748B]">
                          Tell others about your interests, past work, and preferred roles.
                        </p>
                      </div>
                    </div>

                    <div className="md:col-span-8">
                      <div className="relative">
                        <textarea
                          ref={bioInputRef}
                          rows={3}
                          maxLength={500}
                          value={bio}
                          onChange={(e) => setDraft((p) => ({ ...p, bio: e.target.value }))}
                          placeholder="Share your engineering interests, past projects, and preferred team roles (e.g., Frontend Developer, ML Engineer, etc.)..."
                          className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 pb-6 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                        />
                        <span className="pointer-events-none absolute right-3 bottom-2 text-[11px] tabular-nums text-slate-400">
                          {bio.length}/500
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Links & Contact */}
              {showSection("links") && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                  <div className="grid gap-5 md:grid-cols-12">
                    <div className="flex items-start gap-3 md:col-span-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
                        <Link2 className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#0F172A]">
                          Links &amp; Contact
                        </h3>
                        <p className="mt-0.5 text-xs leading-snug text-[#64748B]">
                          Add your professional links and contact details.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4 md:col-span-8">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <Code2 className="h-3.5 w-3.5 text-slate-500" /> GitHub Handle
                          </label>
                          <div className="flex overflow-hidden rounded-xl border border-slate-300/90 bg-white focus-within:border-[#047857] focus-within:ring-2 focus-within:ring-emerald-500/15">
                            <span className="flex items-center border-r border-slate-200 bg-[#F8FAFC] px-2.5 text-xs font-medium text-slate-500">
                              github.com/
                            </span>
                            <input
                              type="text"
                              value={gitHubHandle}
                              onChange={(e) =>
                                setDraft((p) => ({ ...p, gitHubHandle: e.target.value }))
                              }
                              placeholder="username"
                              className="w-full px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <Phone className="h-3.5 w-3.5 text-[#047857]" /> Phone Number
                          </label>
                          <input
                            type="tel"
                            value={phoneNumber}
                            onChange={(e) =>
                              setDraft((p) => ({ ...p, phoneNumber: e.target.value }))
                            }
                            placeholder="+91 98765 43210"
                            className="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <Link2 className="h-3.5 w-3.5 text-slate-500" /> Social / Portfolio Links
                        </label>

                        {socialLinks.length > 0 && (
                          <div className="space-y-1.5">
                            {socialLinks.map((l) => (
                              <div
                                key={l.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <StudioBadge tone="neutral">{l.platform}</StudioBadge>
                                  <a
                                    href={l.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 truncate font-medium text-slate-700 hover:text-[#047857] hover:underline"
                                  >
                                    <span className="truncate">{l.url}</span>
                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                  </a>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeSocialLink(l.id)}
                                  aria-label={`Remove ${l.platform} link`}
                                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <select
                            value={linkPlatform}
                            onChange={(e) => setLinkPlatform(e.target.value)}
                            className="rounded-xl border border-slate-300/90 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#047857]"
                          >
                            <option value="LinkedIn">LinkedIn</option>
                            <option value="Portfolio">Portfolio</option>
                            <option value="LeetCode">LeetCode</option>
                            <option value="Other">Other</option>
                          </select>
                          <input
                            ref={linkInputRef}
                            type="url"
                            value={linkUrl}
                            onChange={(e) => setLinkUrl(e.target.value)}
                            placeholder="https://linkedin.com/in/..."
                            className="flex-1 rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#047857] focus:ring-2 focus:ring-emerald-500/15"
                          />
                          <button
                            type="button"
                            onClick={addSocialLink}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#047857] transition hover:bg-emerald-100"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add Link
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Preview Card Modal */}
      {previewOpen &&
        profile &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
            onClick={() => setPreviewOpen(false)}
          >
            <div
              className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 bg-[#F8FAFC] px-5 py-3.5">
                <span className="text-sm font-semibold text-[#0F172A]">
                  Team Leader Preview Card
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-4 p-5">
                <div className="flex items-center gap-3.5">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={profile.fullName}
                      className="h-14 w-14 rounded-2xl object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#047857] text-lg font-bold text-white">
                      {profile.fullName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h4 className="text-base font-bold text-[#0F172A]">{profile.fullName}</h4>
                    <p className="text-xs text-[#64748B]">
                      {profile.enrollmentCode} • {profile.departmentName}
                    </p>
                    <p className="text-[11px] text-slate-500">{profile.semesterName}</p>
                  </div>
                </div>

                {bio.trim() && (
                  <p className="rounded-xl bg-[#F8FAFC] p-3 text-xs leading-relaxed text-slate-700">
                    {bio}
                  </p>
                )}

                {skills.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {skills.map((s) => (
                        <StudioBadge key={s} tone="emerald">
                          {s}
                        </StudioBadge>
                      ))}
                    </div>
                  </div>
                )}

                {(gitHubHandle.trim() || socialLinks.length > 0) && (
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 text-xs">
                    {gitHubHandle.trim() && (
                      <a
                        href={`https://github.com/${gitHubHandle.trim()}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:border-[#047857] hover:text-[#047857]"
                      >
                        GitHub <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {socialLinks.map((l) => (
                      <a
                        key={l.id}
                        href={l.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:border-[#047857] hover:text-[#047857]"
                      >
                        {l.platform} <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </StudioShell>
  );
}
