import { MODE_COOKIE, SIDEBAR_COOKIE, THEME_COOKIE, modes, sidebarStates, themes } from "./config";

/**
 * Appearance preferences mirrored to localStorage.
 *
 * Home Screen web apps on iOS do not reliably keep cookies written by
 * `document.cookie` across launches, so a reopened app rendered the default
 * theme/mode. localStorage survives there; PREFERENCE_INIT restores it before
 * first paint and re-writes the cookie so later server renders match.
 */
const STORAGE_PREFIX = "luma:pref:";

export function persistAppearancePreference(name: typeof THEME_COOKIE | typeof MODE_COOKIE | typeof SIDEBAR_COOKIE, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${name}`, value);
  } catch {
    // Private mode / storage disabled: the cookie alone still applies.
  }
}

/** Runs before paint (root layout). Also resolves mode "system" against the OS. */
export const PREFERENCE_INIT = `(function(){try{var d=document.documentElement,p=${JSON.stringify(STORAGE_PREFIX)};
function r(n,a,k){var v=null;try{v=localStorage.getItem(p+n)}catch(e){}if(!v||a.indexOf(v)<0)return;d.setAttribute(k,v);
if(document.cookie.indexOf(n+"="+encodeURIComponent(v))<0)document.cookie=n+"="+encodeURIComponent(v)+"; path=/; max-age=31536000; samesite=lax"}
r(${JSON.stringify(THEME_COOKIE)},${JSON.stringify(themes)},"data-theme");
r(${JSON.stringify(MODE_COOKIE)},${JSON.stringify(modes)},"data-mode");
r(${JSON.stringify(SIDEBAR_COOKIE)},${JSON.stringify(sidebarStates)},"data-sidebar");
if(d.getAttribute("data-mode")==="system"){d.setAttribute("data-mode",matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}}catch(e){}})()`;
