import { Suspense } from "react";
import { SupportHealthView } from "@/features/platform/support-health/SupportHealthView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Support & Health | Collabex Super Admin",
  description: "Platform support ticket management and real-time core services health status.",
};

export default function PlatformSupportHealthPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading support & health..." />}>
      <SupportHealthView />
    </Suspense>
  );
}
