import { Suspense } from "react";
import { SecurityAuditView } from "@/features/platform/security-audit/SecurityAuditView";
import { PageLoadingState } from "@/design-system/patterns/PageStates";

export const metadata = {
  title: "Security & Audit | Collabex Super Admin",
  description: "Monitor administrator access, review security events and track important platform activities.",
};

export default function SecurityAuditPage() {
  return (
    <Suspense
      fallback={<PageLoadingState message="Loading Security & Audit console..." />}
    >
      <SecurityAuditView />
    </Suspense>
  );
}
