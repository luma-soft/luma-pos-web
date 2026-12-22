import { unstable_rethrow } from "next/navigation";

/**
 * A lost connection or a stopped server makes a server action throw, which left
 * forms spinning with no message. This turns it into the action's own failure
 * result. Redirects still go through.
 */
export async function settleAction<T>(call: Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await call;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Server action failed:", error);
    return { ok: false, error: "errors.noConfirmation" };
  }
}
