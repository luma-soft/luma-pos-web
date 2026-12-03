/**
 * Which offline-shell screen matches an app URL. Used by the shell to keep
 * in-app links (dashboard tiles, "See all", partner links) inside the shell.
 * public/sw.js has the same mapping for cold launches; keep both in sync.
 */
export const OFFLINE_SCREENS = [
  "overview", "pos", "inventory", "product", "orders", "order", "customers", "customer",
  "suppliers", "supplier", "returnDoc", "reports", "serviceJobs", "more",
] as const;
export type OfflineScreen = (typeof OFFLINE_SCREENS)[number];
export const OFFLINE_ORDER_TABS = ["sale", "returns", "quotes", "bookings"] as const;
export type OfflineOrderTab = (typeof OFFLINE_ORDER_TABS)[number];

const UUID = /^[0-9a-f-]{36}$/i;
const SHELL = "/offline";

function orderTab(value: string | null): OfflineOrderTab | null {
  if (value === "returns" || value === "quotes" || value === "bookings") return value;
  return null;
}

/** Screen params for `url`, or null when the page has no offline version. */
export function offlineScreenParams(url: URL): URLSearchParams | null {
  const params = new URLSearchParams();
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const query = url.searchParams;
  const detailOrderId = query.get("detailOrderId");
  const detailCustomerId = query.get("detailCustomerId");
  const detailSupplierId = query.get("detailSupplierId");
  const expandedReturn = query.get("expandedReturn");
  const returnDoc = path.match(/^\/returns\/([0-9a-f-]{36})$/i);
  const product = path.match(/^\/products\/([0-9a-f-]{36})$/i);
  const order = path.match(/^\/orders\/([0-9a-f-]{36})$/i);
  const customer = path.match(/^\/customers\/([0-9a-f-]{36})$/i);
  const supplier = path.match(/^\/suppliers\/([0-9a-f-]{36})$/i);
  const set = (screen: OfflineScreen, id?: string | null) => {
    params.set("screen", screen);
    if (id) params.set("id", id);
    return params;
  };

  // Detail overlays opened from any list (OrderDetailLink, PartnerDetailLink).
  if (order || (detailOrderId && UUID.test(detailOrderId))) return set("order", order ? order[1] : detailOrderId);
  if (customer || (detailCustomerId && UUID.test(detailCustomerId))) return set("customer", customer ? customer[1] : detailCustomerId);
  if (supplier || (detailSupplierId && UUID.test(detailSupplierId))) return set("supplier", supplier ? supplier[1] : detailSupplierId);
  if (product) return set("product", product[1]);
  if (returnDoc || (expandedReturn && UUID.test(expandedReturn))) return set("returnDoc", returnDoc ? returnDoc[1] : expandedReturn);

  if (path === SHELL) {
    const screen = query.get("screen");
    return OFFLINE_SCREENS.includes(screen as OfflineScreen) ? new URLSearchParams(query) : params;
  }
  if (path === "/dashboard" || path === "/") {
    set("overview");
    const range = query.get("range");
    if (range) params.set("range", range);
    return params;
  }
  if (path === "/pos") return set("pos");
  if (path === "/reports") {
    set("reports");
    for (const key of ["period", "tab"]) {
      const value = query.get(key);
      if (value) params.set(key, value);
    }
    return params;
  }
  if (path === "/more") return set("more");
  if (path === "/services/jobs") {
    set("serviceJobs");
    if (query.get("scope") === "week") params.set("scope", "week");
    return params;
  }
  if (path === "/suppliers" || (path === "/partners" && query.get("tab") === "suppliers")) return set("suppliers");
  if (path === "/customers" || path === "/partners") {
    set("customers");
    if (query.get("owing") === "1") params.set("owing", "1");
    return params;
  }
  const documentPath = path.match(/^\/(returns|quotes|bookings)$/);
  if (documentPath || path === "/sales" || path === "/orders" || path === "/invoices") {
    set("orders");
    const tab = orderTab(documentPath ? documentPath[1] : query.get("tab"));
    if (tab) params.set("tab", tab);
    return params;
  }
  if (path === "/inventory" || path.startsWith("/inventory/") || path === "/products") {
    // Only the product list exists offline; keep its filters (q, category, stock, low, sort...).
    const tab = query.get("tab");
    if (tab && tab !== "products") return null;
    for (const [key, value] of query) if (key !== "tab" && key !== "screen") params.set(key, value);
    return set("inventory");
  }
  return null;
}
