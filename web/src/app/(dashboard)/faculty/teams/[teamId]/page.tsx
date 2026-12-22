import { Suspense } from "react";
import { FacultyTeamWorkspaceView } from "@/features/faculty/views/FacultyTeamWorkspaceView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Team Project Workspace | Collabex",
  description: "Dedicated project team supervision, deliverables vault, and proposal reviews.",
};

export default async function TeamWorkspacePage(props: {
  params: Promise<{ teamId: string }>;
}) {
  const params = await props.params;

  return (
    <Suspense fallback={<PageLoadingState message="Loading project workspace..." />}>
      <FacultyTeamWorkspaceView teamId={params.teamId} />
    </Suspense>
  );
}
