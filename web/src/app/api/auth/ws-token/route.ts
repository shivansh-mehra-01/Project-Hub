import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  getBackendApiUrl,
  REFRESH_COOKIE,
  setAuthCookies,
} from "@/lib/bff/authCookies";
import { getClientForwardingHeaders } from "@/lib/bff/forwardedHeaders";
import { executeSingleFlightRefresh } from "@/lib/bff/refreshSingleFlight";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
};

export async function GET(req: NextRequest) {
  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  const forwardingHeaders = getClientForwardingHeaders(req);
  const hubUrl = `${getBackendApiUrl()}/hubs/team-formation`;

  if (accessToken) {
    const meRes = await fetch(`${getBackendApiUrl()}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        ...forwardingHeaders,
      },
    }).catch(() => null);

    if (meRes?.ok) {
      return NextResponse.json(
        { authenticated: true, token: accessToken, hubUrl },
        { headers: NO_STORE_HEADERS }
      );
    }
  }

  if (refreshToken) {
    const refreshResult = await executeSingleFlightRefresh(
      refreshToken,
      getBackendApiUrl(),
      forwardingHeaders
    );

    if (refreshResult.ok && refreshResult.data?.token && refreshResult.data?.refreshToken) {
      const res = NextResponse.json(
        { authenticated: true, token: refreshResult.data.token, hubUrl },
        { headers: NO_STORE_HEADERS }
      );
      setAuthCookies(res, refreshResult.data.token, refreshResult.data.refreshToken);
      return res;
    }
  }

  return NextResponse.json(
    { authenticated: false },
    { status: 401, headers: NO_STORE_HEADERS }
  );
}
