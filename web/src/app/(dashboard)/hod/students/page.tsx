import React, { Suspense } from "react";
import { HodPeopleView } from "@/features/hod/views/HodPeopleView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export default function HodStudentsPage() {
  return (
    <Suspense
      fallback={<PageLoadingState message="Loading department student roster..." />}
    >
      <HodPeopleView defaultTab="students" />
    </Suspense>
  );
}
