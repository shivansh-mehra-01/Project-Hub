import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepperGPSProps {
  currentStep: number; // 1 to 4
  viewingStep?: number;
  onStepClick?: (step: number) => void;
  className?: string;
}

const steps = [
  { step: 1, label: "Team Formation", sub: "Members & Guide" },
  { step: 2, label: "Approval", sub: "Coordinator Review" },
  { step: 3, label: "Active Build", sub: "Tasks, Logs & Milestones" },
  { step: 4, label: "Viva & Closure", sub: "Evaluation & Archive" },
];

export const StepperGPS: React.FC<StepperGPSProps> = ({ currentStep, viewingStep, onStepClick, className }) => {
  return (
    <div className={cn("w-full bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-2xs", className)}>
      <div className="flex items-center justify-between overflow-x-auto gap-2">
        {steps.map((s, idx) => {
          const isCompleted = s.step < currentStep;
          const isCurrent = s.step === currentStep;
          const isViewing = viewingStep === s.step;
          const isClickable = Boolean(onStepClick && s.step <= currentStep);

          return (
            <React.Fragment key={s.step}>
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onStepClick?.(s.step)}
                className={cn(
                  "flex items-center gap-2.5 shrink-0 text-left rounded-lg px-1.5 py-1 transition-colors",
                  isClickable ? "cursor-pointer hover:bg-slate-50" : "cursor-default",
                  isViewing && !isCurrent ? "ring-1 ring-brand-primary/40 bg-brand-primary/5" : ""
                )}
              >
                <div
                  className={cn(
                    "h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold transition-all tabular-nums",
                    isCompleted
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                      ? "bg-brand-primary text-white ring-4 ring-brand-primary-tint"
                      : "bg-[#F1F5F9] text-[#94A3B8] border border-[#E2E8F0]"
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : s.step}
                </div>
                <div className="flex flex-col">
                  <span
                    className={cn(
                      "text-xs font-semibold leading-none",
                      isCurrent
                        ? "text-brand-primary"
                        : isCompleted
                        ? "text-[#0F172A]"
                        : "text-[#94A3B8]"
                    )}
                  >
                    {s.label}
                  </span>
                  <span className="text-[10px] text-[#64748B] hidden sm:inline mt-0.5">
                    {s.sub}
                  </span>
                </div>
              </button>

              {idx < steps.length - 1 && (
                <div
                  className={cn(
                    "flex-1 h-0.5 mx-2 min-w-[20px] rounded transition-colors hidden sm:block",
                    isCompleted ? "bg-emerald-500" : "bg-[#E2E8F0]"
                  )}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

