"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { UN_SDG_GOALS, formatSdgLabel } from "@/features/shared/projectIdeaCatalog";

export interface SdgMultiSelectProps {
  label?: string;
  primarySdg: string;
  secondarySdgs: string[];
  onChange: (primarySdg: string, secondarySdgs: string[]) => void;
  className?: string;
}

export const SdgMultiSelect: React.FC<SdgMultiSelectProps> = ({
  label = "SDG Goals (Optional)",
  primarySdg,
  secondarySdgs,
  onChange,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedList = useMemo(() => {
    const items: string[] = [];
    if (primarySdg) items.push(primarySdg);
    for (const s of secondarySdgs) {
      if (s && !items.includes(s)) items.push(s);
    }
    return items.slice(0, 3);
  }, [primarySdg, secondarySdgs]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return UN_SDG_GOALS;
    return UN_SDG_GOALS.filter(
      (g) => g.label.toLowerCase().includes(q) || String(g.number) === q
    );
  }, [query]);

  const toggleGoal = (code: string) => {
    if (selectedList.includes(code)) {
      const next = selectedList.filter((c) => c !== code);
      onChange(next[0] || "", next.slice(1));
    } else {
      if (selectedList.length >= 3) return;
      const next = [...selectedList, code];
      onChange(next[0] || "", next.slice(1));
    }
  };

  return (
    <div ref={containerRef} className={cn("relative w-full space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-[#0F172A] tracking-tight">
          {label}
        </label>
        <span className="text-[11px] text-slate-500">1 Primary + up to 2 Secondary</span>
      </div>

      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery("");
        }}
        className={cn(
          "flex min-h-[36px] w-full items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-left hover:border-slate-300 transition-colors cursor-pointer",
          open && "border-brand-primary ring-2 ring-brand-primary/15"
        )}
      >
        <span className={selectedList.length > 0 ? "text-[#0F172A] font-medium" : "text-slate-400"}>
          {selectedList.length > 0
            ? `${selectedList.length} SDG${selectedList.length > 1 ? "s" : ""} selected`
            : "Select UN SDG goals (optional)..."}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0 ml-2" />
      </button>

      {selectedList.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {selectedList.map((code, idx) => (
            <span
              key={code}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium border",
                idx === 0
                  ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                  : "bg-slate-50 text-slate-700 border-slate-200"
              )}
            >
              <span className="font-semibold">{idx === 0 ? "Primary:" : "Secondary:"}</span>
              <span>{formatSdgLabel(code)}</span>
              <button
                type="button"
                onClick={() => toggleGoal(code)}
                className="ml-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={`Remove ${code}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white shadow-lg overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 px-2.5 py-2">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search SDG by number or name..."
              className="w-full text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.map((g) => {
              const isSelected = selectedList.includes(g.code);
              const disabled = !isSelected && selectedList.length >= 3;
              return (
                <button
                  key={g.code}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleGoal(g.code)}
                  className={cn(
                    "flex w-full items-center justify-between px-3 py-2 text-xs text-left transition-colors",
                    disabled ? "opacity-45 cursor-not-allowed" : "hover:bg-slate-50 cursor-pointer",
                    isSelected && "bg-emerald-50/70 text-emerald-900 font-semibold"
                  )}
                >
                  <span className="truncate">{g.label}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
