import { Suspense } from "react";
import { HodPeopleView } from "@/features/hod/views/HodPeopleView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export default function HODFacultyPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading faculty directory..." />}>
      <HodPeopleView defaultTab="faculty" />
    </Suspense>
  );
}
