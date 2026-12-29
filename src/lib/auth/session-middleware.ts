import { NextResponse, type NextRequest } from "next/server";
import type { LumaAuthenticatedUser } from "@backend/lib/auth/lumapos-auth";
import { Routes } from "@/lib/routes";
import { ONLINE_SALES_ENABLED } from "@/lib/features";
import { AUTH_SESSION_COOKIE } from "@/lib/auth/provider";
import { BackendUnavailableError, requestBackend } from "@/lib/backend/rpc";
import { forwardApiRequest } from "@/lib/backend/api-forward";

const CACHE_MS = 30_000;
const CACHE_LIMIT = 500;
const sessions = new Map<string, { user: LumaAuthenticatedUser | null; at: number }>();

/**
 * The signed-in user for a session cookie, asked from the backend and kept
 * for 30 seconds so page navigation does not query it on every request.
 * Signing out deletes the session in the backend; a cached answer here only
 * decides between the page and the login screen, and every page and action
 * checks the session again in the backend.
 */
async function sessionUser(token: string, request: NextRequest): Promise<LumaAuthenticatedUser | null> {
  const now = Date.now();
  const cached = sessions.get(token);
  if (cached && now - cached.at < CACHE_MS) return cached.user;
  const { reply } = await requestBackend("lib/auth/web-session-check.ts#getWebSessionUser", [token], request.headers);
  // A failed check (database restarting, …) is not "signed out": do not cache it.
  if (reply.status !== "ok") throw new BackendUnavailableError(`session check: ${reply.status}`);
  const user = reply.value as LumaAuthenticatedUser | null;
  sessions.delete(token);
  sessions.set(token, { user, at: now });
  if (sessions.size > CACHE_LIMIT) sessions.delete(sessions.keys().next().value!);
  return user;
}

function serverUnavailable() {
  return new NextResponse(
    `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hải Đăng POS</title><body style="font:16px/1.5 -apple-system,sans-serif;margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;text-align:center;background:#F2F2F7;color:#1c1c1e"><p style="margin:0">Máy chủ chưa sẵn sàng. Thử lại sau ít giây.<br>The server is not ready. Try again in a moment.</p><a href="" style="color:#0b63e5;font-weight:600">Thử lại / Retry</a></body></html>`,
    { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "5" } },
  );
}

export async function updateLumaSession(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Backend-only endpoint: only this server calls it, with the proxy secret.
  if (path.startsWith("/api/web/")) return new NextResponse("Not Found", { status: 404 });

  const token = request.cookies.get(AUTH_SESSION_COOKIE)?.value;
  const isAuthPath = path.startsWith(Routes.Login) || path.startsWith(Routes.Register);
  const isApiPath = path.startsWith("/api");
  const isPortalPath = path.startsWith("/portal");
  const isPublic =
    isAuthPath ||
    isApiPath ||
    isPortalPath ||
    path === Routes.Home ||
    path === Routes.CameraQuote ||
    path.startsWith(`${Routes.CameraQuote}/`) ||
    path === "/camera-price-list" ||
    path === "/privacy" ||
    path === "/support" ||
    path === Routes.HunonicPriceList ||
    path === Routes.RangDongSmartPriceList;
  // API requests go to the backend, which checks the session itself.
  if (isApiPath) return forwardApiRequest(request);

  let user: LumaAuthenticatedUser | null = null;
  try {
    if (token) user = await sessionUser(token, request);
  } catch (error) {
    if (!(error instanceof BackendUnavailableError)) throw error;
    // Keep the session: the service worker answers a 503 with the offline
    // screens, while a redirect would ask a signed-in user to sign in again.
    if (!isPublic) return serverUnavailable();
  }

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = Routes.Login;
    return NextResponse.redirect(url);
  }

  if (user && isAuthPath) {
    const url = request.nextUrl.clone();
    if (ONLINE_SALES_ENABLED && user.email?.toLowerCase() === "review@lumapos.shop") {
      url.pathname = Routes.OnlineSales;
      url.searchParams.set("tab", "overview");
      url.searchParams.set("channel", "shopee");
    } else {
      url.pathname = Routes.Dashboard;
    }
    return NextResponse.redirect(url);
  }

  return NextResponse.next({ request });
}
