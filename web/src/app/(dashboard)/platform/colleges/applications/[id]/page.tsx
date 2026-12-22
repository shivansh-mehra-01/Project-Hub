import { Suspense } from "react";
import { ApplicationDetailsView } from "@/features/platform/colleges/ApplicationDetailsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Application Details | Collabex Super Admin",
  description: "Review and process institutional onboarding application on Project Hub.",
};

export default async function ApplicationDetailsPage(props: {
  params: Promise<{ id: string }>;
}) {
  const params = await props.params;

  return (
    <Suspense fallback={<PageLoadingState message="Loading application details..." />}>
      <ApplicationDetailsView id={params.id} />
    </Suspense>
  );
}
