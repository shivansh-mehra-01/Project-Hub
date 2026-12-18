import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  clearAuthCookies,
  getBackendApiUrl,
  isJwtExpired,
  REFRESH_COOKIE,
  setAuthCookies,
  validateCsrfOrigin,
} from "@/lib/bff/authCookies";
import { getClientForwardingHeaders } from "@/lib/bff/forwardedHeaders";
import { executeSingleFlightRefresh } from "@/lib/bff/refreshSingleFlight";

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!validateCsrfOrigin(req)) {
    return NextResponse.json({ message: "CSRF origin validation failed." }, { status: 403 });
  }

  const { path } = await context.params;
  const targetPath = path.join("/");
  const search = req.nextUrl.search || "";
  const targetUrl = `${getBackendApiUrl()}/${targetPath}${search}`;

  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  const clientForwardingHeaders = getClientForwardingHeaders(req);

  const forwardHeaders = new Headers(clientForwardingHeaders);
  const contentType = req.headers.get("content-type");
  if (contentType) forwardHeaders.set("Content-Type", contentType);
  const accept = req.headers.get("accept");
  if (accept) forwardHeaders.set("Accept", accept);

  let updatedTokens: { token: string; refreshToken: string } | null = null;
  let refreshWasRace = false;

  if ((!accessToken || isJwtExpired(accessToken)) && refreshToken) {
    const preRefreshResult = await executeSingleFlightRefresh(
      refreshToken,
      getBackendApiUrl(),
      clientForwardingHeaders
    );
    if (preRefreshResult.ok && preRefreshResult.data?.token && preRefreshResult.data?.refreshToken) {
      updatedTokens = {
        token: preRefreshResult.data.token,
        refreshToken: preRefreshResult.data.refreshToken,
      };
      forwardHeaders.set("Authorization", `Bearer ${preRefreshResult.data.token}`);
    } else if (preRefreshResult.isRace) {
      refreshWasRace = true;
      if (accessToken) forwardHeaders.set("Authorization", `Bearer ${accessToken}`);
    } else if (accessToken) {
      forwardHeaders.set("Authorization", `Bearer ${accessToken}`);
    }
  } else if (accessToken) {
    forwardHeaders.set("Authorization", `Bearer ${accessToken}`);
  }

  const method = req.method.toUpperCase();
  const bodyBuffer =
    method !== "GET" && method !== "HEAD" ? await req.arrayBuffer() : undefined;

  let backendRes = await fetch(targetUrl, {
    method,
    headers: forwardHeaders,
    body: bodyBuffer,
  });

  if (backendRes.status === 401 && refreshToken && !updatedTokens) {
    const refreshResult = await executeSingleFlightRefresh(
      refreshToken,
      getBackendApiUrl(),
      clientForwardingHeaders
    );

    if (refreshResult.ok && refreshResult.data?.token && refreshResult.data?.refreshToken) {
      updatedTokens = {
        token: refreshResult.data.token,
        refreshToken: refreshResult.data.refreshToken,
      };
      forwardHeaders.set("Authorization", `Bearer ${refreshResult.data.token}`);
      backendRes = await fetch(targetUrl, {
        method,
        headers: forwardHeaders,
        body: bodyBuffer,
      });
    } else if (refreshResult.isRace) {
      refreshWasRace = true;
    }
  }

  const resHeaders = new Headers();
  const resContentType = backendRes.headers.get("content-type");
  if (resContentType) resHeaders.set("Content-Type", resContentType);
  const contentDisposition = backendRes.headers.get("content-disposition");
  if (contentDisposition) resHeaders.set("Content-Disposition", contentDisposition);

  const isNullBodyStatus =
    backendRes.status === 204 ||
    backendRes.status === 205 ||
    backendRes.status === 304;
  const resBody = isNullBodyStatus ? null : await backendRes.arrayBuffer();
  const res = new NextResponse(resBody, {
    status: backendRes.status,
    headers: resHeaders,
  });

  if (updatedTokens) {
    setAuthCookies(res, updatedTokens.token, updatedTokens.refreshToken);
  } else if (backendRes.status === 401 && !refreshWasRace) {
    clearAuthCookies(res);
  }

  return res;
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
