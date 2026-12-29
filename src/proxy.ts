import { NextResponse, type NextRequest } from "next/server";
import { authProvider } from "@/lib/auth/provider";
import { forwardApiRequest } from "@/lib/backend/api-forward";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/api/health/live" || path === "/api/health/ready") {
    return forwardApiRequest(request);
  }

  if (process.env.LUMAPOS_MAINTENANCE_MODE === "true") {
    const method = request.method.toUpperCase();
    const scheduledOrWorkerRoute = path.startsWith("/api/cron/") || path.startsWith("/api/workers/");
    if (scheduledOrWorkerRoute || !["GET", "HEAD", "OPTIONS"].includes(method)) {
      return NextResponse.json(
        { ok: false, error: "MAINTENANCE_MODE" },
        { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } },
      );
    }
  }

  if (authProvider() === "lumapos") {
    const { updateLumaSession } = await import("./lib/auth/session-middleware");
    return await updateLumaSession(request);
  }

  const { updateSession } = await import("./lib/supabase/middleware");
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|pdfjs/|favicon.ico|sw\\.js|offline\\.html|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
