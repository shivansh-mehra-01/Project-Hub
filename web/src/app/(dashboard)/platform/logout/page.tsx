"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authApi, clearAuthSession } from "@/lib/api";

export default function PlatformLogoutPage() {
  const router = useRouter();

  useEffect(() => {
    void authApi
      .logout()
      .catch(() => null)
      .finally(() => {
        clearAuthSession();
        router.replace("/login");
      });
  }, [router]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center text-sm text-slate-500">
      Signing out...
    </div>
  );
}
