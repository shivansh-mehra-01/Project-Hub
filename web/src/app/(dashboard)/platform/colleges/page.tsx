import { Suspense } from "react";
import { CollegesView } from "@/features/platform/colleges/CollegesView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Colleges | Collabex Super Admin",
  description: "Manage affiliated colleges, tenant status, capacity, and onboarding applications.",
};

export default function CollegesPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading colleges..." />}>
      <CollegesView />
    </Suspense>
  );
}
