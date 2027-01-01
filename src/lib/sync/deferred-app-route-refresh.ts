export function shouldRefreshDeferredAppPath({
  routeChanged,
  pendingPath,
  currentPath,
  modalOpen,
}: {
  routeChanged: boolean;
  pendingPath: string | null;
  currentPath: string;
  modalOpen: boolean;
}) {
  return routeChanged && pendingPath === currentPath && !modalOpen;
}

/** Screens holding typed-in work; only the person decides when those start over. */
const EDITING_PATH = /^\/pos(\/|$)|\/(new|edit|merge)(\/|$)/;

/**
 * Home Screen app coming back from the background: iOS keeps the old screen for
 * hours, so yesterday's orders and a "today" filter of yesterday stay on it.
 */
export function shouldRefreshOnResume({
  age,
  staleAfter,
  currentPath,
  modalOpen,
  editing,
}: {
  age: number;
  staleAfter: number;
  currentPath: string;
  modalOpen: boolean;
  editing: boolean;
}) {
  return age >= staleAfter && !modalOpen && !editing && !EDITING_PATH.test(currentPath);
}
