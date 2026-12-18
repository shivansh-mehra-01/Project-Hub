import { Suspense } from "react";
import { AnalyticsReportsView } from "@/features/platform/analytics/AnalyticsReportsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Analytics & Adoption | Colabex Super Admin",
  description: "Track platform adoption, multi-tenant utilization, and institutional growth across Colabex.",
};

export default function AnalyticsReportsPage() {
  return (
    <Suspense
      fallback={<PageLoadingState message="Loading Analytics & Reports workspace..." />}
    >
      <AnalyticsReportsView />
    </Suspense>
  );
}
