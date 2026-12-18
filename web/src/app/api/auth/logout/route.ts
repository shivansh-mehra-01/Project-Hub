import { after, NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  clearAuthCookies,
  getBackendApiUrl,
  validateCsrfOrigin,
} from "@/lib/bff/authCookies";
import { getClientForwardingHeaders } from "@/lib/bff/forwardedHeaders";

export async function POST(req: NextRequest) {
  if (!validateCsrfOrigin(req)) {
    return NextResponse.json({ message: "CSRF origin validation failed." }, { status: 403 });
  }

  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  if (accessToken) {
    const forwardingHeaders = getClientForwardingHeaders(req);
    const backendUrl = `${getBackendApiUrl()}/api/auth/logout`;
    after(async () => {
      await fetch(backendUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
          ...forwardingHeaders,
        },
      }).catch(() => null);
    });
  }

  const res = NextResponse.json({ success: true });
  clearAuthCookies(res);
  return res;
}
