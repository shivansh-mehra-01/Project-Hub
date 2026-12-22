import { Suspense } from "react";
import { CollegeDetailsView } from "@/features/platform/colleges/CollegeDetailsView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "College Profile | Collabex Super Admin",
  description: "Institutional profile, subscription tier, administrator details, and audit history.",
};

async function CollegeDetailsContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CollegeDetailsView id={id} />;
}

export default function CollegeDetailsPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageLoadingState message="Loading college profile..." />}>
      <CollegeDetailsContent params={props.params} />
    </Suspense>
  );
}
