import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { Routes } from "@/lib/routes";
import { notificationHref } from "../notification-actions";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Where a tapped notification leads (public/sw.js); each screen checks access itself. */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const id = params.get("id") ?? "";
  redirect(notificationHref({
    target: params.get("target") ?? undefined,
    entityType: params.get("entityType") ?? undefined,
    id: UUID.test(id) ? id : undefined,
  }) ?? Routes.Notifications);
}
