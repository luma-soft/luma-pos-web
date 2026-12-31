import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { SidebarToggle } from "@/components/sidebar-toggle";
import { Text } from "@/components/ui/text";
import type { Role } from "@/lib/auth/roles";
import type { SidebarState } from "@/lib/theme/config";

/** Desktop sidebar (store name, menu, footer), shared by the app layout and the offline shell. */
export function AppSidebar({ storeName, role, initial, footer, children }: { storeName: string; role: Role; initial: SidebarState; footer: ReactNode; children: ReactNode }) {
  const t = useTranslations();
  return (
    <div className="app-sidebar-shell">
      <SidebarToggle initial={initial} />
      <aside id="app-sidebar" className="app-sidebar w-60 shrink-0 bg-surface border-border flex flex-col overflow-hidden max-lg:border-r lg:absolute lg:inset-y-0 lg:right-0">
        <div className="flex items-center gap-2.5 px-4 py-4 border-b border-border lg:pr-12">
          <div className="w-9 h-9 rounded-xl shrink-0 grid place-items-center text-white font-extrabold bg-gradient-to-br from-primary-600 to-primary-400">
            H
          </div>
          <div className="min-w-0 flex-1">
            <Text as="h1" weight="bold" truncate className="leading-tight" text={storeName || t("common.appName")} />
            <Text as="p" variant="muted" truncate className="text-[11px]" text={role === "owner" ? "Admin" : role} />
          </div>
        </div>
        {children}
        <div className="p-3 border-t border-border space-y-2">{footer}</div>
      </aside>
    </div>
  );
}
