import { Suspense } from "react";
import { HodApprovalsView } from "@/features/hod/views/HodApprovalsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export default function HODApprovalsPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading approvals queue..." />}>
      <HodApprovalsView />
    </Suspense>
  );
}
