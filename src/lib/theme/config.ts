/** Theme từ design system. "luma" = brand warm-neutral + teal (mặc định). */
export const themes = ["luma", "ocean", "terra", "emerald", "violet"] as const;
export type Theme = (typeof themes)[number];
export const defaultTheme: Theme = "luma";
export const THEME_COOKIE = "ui_theme";

/** Chế độ sáng/tối. "system" = theo hệ điều hành. Mặc định: sáng. */
export const modes = ["light", "dark", "system"] as const;
export type Mode = (typeof modes)[number];
export const defaultMode: Mode = "light";
export const MODE_COOKIE = "ui_mode";

/** Desktop sidebar: shown or hidden (below lg the sidebar is a drawer and ignores this). */
export const sidebarStates = ["expanded", "collapsed"] as const;
export type SidebarState = (typeof sidebarStates)[number];
export const SIDEBAR_COOKIE = "ui_sidebar";

export const themeMeta: Record<Theme, { label: string; swatch: string }> = {
  luma:    { label: "Luma",       swatch: "oklch(0.52 0.10 180)" },
  ocean:   { label: "Ocean",      swatch: "oklch(0.546 0.245 262.881)" },
  terra:   { label: "Terracotta", swatch: "oklch(0.55 0.155 38)" },
  emerald: { label: "Emerald",    swatch: "oklch(0.596 0.145 163.225)" },
  violet:  { label: "Violet",     swatch: "oklch(0.541 0.281 293.009)" },
};
