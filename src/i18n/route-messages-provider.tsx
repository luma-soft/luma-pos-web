import { getMessages } from "next-intl/server";
import { pickMessagePaths } from "./route-messages";
import { ScopedMessages } from "./scoped-messages";

/**
 * Sends the message subtrees `paths` (listed in ROUTE_MESSAGES) to the
 * browser with this screen only; the root provider leaves them out.
 */
export async function RouteMessages({ paths, children }: { paths: readonly string[]; children: React.ReactNode }) {
  const messages = await getMessages();
  return <ScopedMessages extra={pickMessagePaths(messages, paths)}>{children}</ScopedMessages>;
}
