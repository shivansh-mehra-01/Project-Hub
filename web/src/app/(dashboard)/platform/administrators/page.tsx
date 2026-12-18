import { Suspense } from "react";
import { PlatformAdministratorsView } from "@/features/platform/administrators/PlatformAdministratorsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Platform Administrators | Colabex Super Admin",
  description: "Platform operator management with predefined roles and audit logging.",
};

export default function PlatformAdministratorsPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading platform administrators..." />}>
      <PlatformAdministratorsView />
    </Suspense>
  );
}
