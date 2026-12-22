"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { CollabexLogo } from "@/components/brand/CollabexLogo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#0F172A]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="shrink-0">
            <CollabexLogo variant="dark" size="sm" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#workflow" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#roles" className="hover:text-white transition-colors">
              Roles
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/onboarding"
              className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-lg text-sm font-medium text-slate-200 hover:text-white transition-colors"
            >
              Activate Account
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold transition-colors"
            >
              Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-4xl mx-auto px-5 py-20 lg:py-28 text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#047857] text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#047857]" />
              Academic Project &amp; Evaluation Platform
            </div>

            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
              Manage college projects and evaluations in one clean workspace.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
              From team formation and weekly progress logs to custom evaluation plans,
              team and individual marking, and CSV marksheets.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold transition-colors"
              >
                Sign In to Workspace
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/onboarding"
                className="inline-flex items-center px-6 py-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors"
              >
                Activate College Account
              </Link>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="max-w-6xl mx-auto px-5 py-16 lg:py-20 space-y-10 scroll-mt-16">
          <div className="text-center space-y-2 max-w-xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Simple End-to-End Flow
            </h2>
            <p className="text-sm text-slate-600">
              Three clear steps for every academic semester.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: "01",
                icon: Users,
                title: "Form Teams & Approve",
                desc: "Students form teams, submit proposals, and get guided under department faculty.",
              },
              {
                step: "02",
                icon: ClipboardCheck,
                title: "Plan & Collect Submissions",
                desc: "HODs and Coordinators define custom stages, dates, marks, and flexible file or URL slots.",
              },
              {
                step: "03",
                icon: ShieldCheck,
                title: "Mark, Lock & Export",
                desc: "Guides and faculty record team and individual marks, lock final results, and export CSV marksheets.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-9 h-9 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-400">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Roles */}
        <section id="roles" className="bg-white border-t border-slate-200 py-16 lg:py-20 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-5 space-y-10">
            <div className="text-center space-y-2 max-w-xl mx-auto">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Built for Every Campus Role
              </h2>
              <p className="text-sm text-slate-600">
                Role-scoped access with clean, focused screens.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  icon: Building2,
                  title: "College Admin",
                  desc: "Manage sessions, departments, faculty rosters, student enrollment, and HOD appointments.",
                },
                {
                  icon: UserCheck,
                  title: "HOD & Coordinator",
                  desc: "Run project windows, assign guides, build evaluation plans, approve proposals, and export reports.",
                },
                {
                  icon: GraduationCap,
                  title: "Faculty Guide",
                  desc: "Supervise assigned teams, review weekly logs and documents, request revisions, and enter marks.",
                },
                {
                  icon: Users,
                  title: "Students",
                  desc: "Form teams, track tasks and logs, submit files or links within dates, and view locked scores.",
                },
              ].map((r) => {
                const Icon = r.icon;
                return (
                  <div
                    key={r.title}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-2.5"
                  >
                    <Icon className="w-5 h-5 text-[#047857]" />
                    <h3 className="text-sm font-bold text-slate-900">{r.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{r.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#0F172A] text-slate-400 border-t border-white/10">
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <CollabexLogo variant="dark" size="sm" />
            <span>© {new Date().getFullYear()} Collabex</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-white transition-colors">
              Sign In
            </Link>
            <Link href="/onboarding" className="hover:text-white transition-colors">
              Activate Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
