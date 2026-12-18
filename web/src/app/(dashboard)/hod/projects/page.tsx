import { Suspense } from "react";
import { HodProjectsView } from "@/features/hod/views/HodProjectsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export default function HODProjectsPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading projects..." />}>
      <HodProjectsView />
    </Suspense>
  );
}
