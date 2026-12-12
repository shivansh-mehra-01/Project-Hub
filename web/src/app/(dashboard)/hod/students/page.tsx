import React, { Suspense } from "react";
import { HodPeopleView } from "@/features/hod/views/HodPeopleView";

export default function HodStudentsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-slate-500">
          Loading department student roster...
        </div>
      }
    >
      <HodPeopleView defaultTab="students" />
    </Suspense>
  );
}
