/**
 * Maps an error thrown by a server action call to a message key, so forms can
 * say what went wrong instead of a bare "Có lỗi xảy ra".
 */
export type ActionErrorKey = "common.staleVersion" | "common.networkError" | "common.error";

export function isStaleActionError(error: unknown) {
  if (!(error instanceof Error)) return false;
  return error.name === "UnrecognizedActionError" || /Server Action ".*" was not found on the server/.test(error.message);
}

export function actionErrorKey(error: unknown): ActionErrorKey {
  if (isStaleActionError(error)) return "common.staleVersion";
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "common.networkError";
  if (error instanceof TypeError && /fetch|network|load failed/i.test(error.message)) return "common.networkError";
  return "common.error";
}
