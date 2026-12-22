import { Suspense } from "react";
import { PlatformProfileView } from "@/features/platform/profile/PlatformProfileView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "My Profile | Collabex Super Admin",
  description: "Personal account, authentication, active sessions, and preferences for the Super Admin.",
};

export default function PlatformProfilePage() {
  return (
    <Suspense
      fallback={<PageLoadingState message="Loading My Profile..." />}
    >
      <PlatformProfileView />
    </Suspense>
  );
}
