import { Suspense } from "react";
import { AnnouncementsView } from "@/features/platform/announcements/AnnouncementsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Announcements | Collabex Super Admin",
  description: "Platform-wide communications, maintenance notices, and operational announcements for affiliated colleges.",
};

export default function PlatformAnnouncementsPage() {
  return (
    <Suspense fallback={<PageLoadingState message="Loading announcements..." />}>
      <AnnouncementsView />
    </Suspense>
  );
}
