import React, { Suspense } from "react";
import { HodPeopleView } from "@/features/hod/views/HodPeopleView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export default function HodPeoplePage() {
  return (
    <Suspense
      fallback={<PageLoadingState message="Loading department students & faculty..." />}
    >
      <HodPeopleView />
    </Suspense>
  );
}
