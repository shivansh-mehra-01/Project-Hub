import { Suspense } from "react";
import { HodReportsView } from "@/features/hod/views/HodReportsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export default function HODReportsPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading reports tabulation..." />}>
      <HodReportsView />
    </Suspense>
  );
}
