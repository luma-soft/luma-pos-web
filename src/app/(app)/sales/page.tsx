import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ClipboardList, FilePlus2, RotateCcw, ShoppingCart } from "lucide-react";
import { Routes } from "@/lib/routes";
import { buttonVariants } from "@/components/ui/button-variants";
import { SALES_PAGE_CLASS, SALES_TABS, SalesHeader } from "./sales-header";
import { OrdersTab } from "./tabs/orders";
import { QuotesTab } from "./tabs/quotes";
import { BookingsTab } from "./tabs/bookings";
import { EInvoicesTab } from "./tabs/einvoices";
import { ReturnsTab } from "./tabs/returns";
import { EINVOICE_UI_ENABLED } from "@/lib/features";
import { requireStoreContext } from "@/lib/auth/store-context";
import { cn } from "@/lib/utils";
import { ListPrimaryActionProvider } from "@/components/list-search-filter";

export const dynamic = "force-dynamic";

export default async function SalesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [t, context] = await Promise.all([getTranslations(), requireStoreContext()]);
  const params = await searchParams;
  const einvoiceEnabled = EINVOICE_UI_ENABLED && context.features.einvoice;
  const tabs = einvoiceEnabled ? [...SALES_TABS, { tab: "einvoices", labelKey: "nav.einvoices" }] : SALES_TABS;
  const tab = params.tab === "einvoices" && !einvoiceEnabled ? "orders" : params.tab ?? "orders";
  const primaryLabels = {
    orders: t("orders.createViaPos"),
    returns: t("returns.create"),
    quotes: t("quotes.createQuote"),
    bookings: t("bookings.createViaPos"),
  };

  return (
    <div className={SALES_PAGE_CLASS}>
      <SalesHeader tabs={tabs} action={<SalesPrimaryAction tab={tab} labels={primaryLabels} />} />

      <ListPrimaryActionProvider action={salesPrimaryAction(tab, primaryLabels)}>
        {tab === "quotes" ? <QuotesTab searchParams={params} />
          : tab === "returns" ? <ReturnsTab searchParams={params} />
          : tab === "bookings" ? <BookingsTab searchParams={params} />
          : tab === "einvoices" && einvoiceEnabled ? <EInvoicesTab />
          : <OrdersTab searchParams={params} />}
      </ListPrimaryActionProvider>
    </div>
  );
}

function salesPrimaryAction(tab: string, labels: Record<"orders" | "returns" | "quotes" | "bookings", string>) {
  if (tab === "returns") return { href: `${Routes.POS}?draft=return_quick`, label: labels.returns };
  if (tab === "quotes") return { href: `${Routes.POS}?draft=quote`, label: labels.quotes };
  if (tab === "bookings") return { href: Routes.POS, label: labels.bookings };
  if (tab === "orders") return { href: Routes.POS, label: labels.orders };
  return null;
}

function SalesPrimaryAction({
  tab,
  labels,
}: {
  tab: string;
  labels: Record<"orders" | "returns" | "quotes" | "bookings", string>;
}) {
  const action = tab === "returns"
    ? {
        href: `${Routes.POS}?draft=return_quick`,
        label: labels.returns,
        icon: RotateCcw,
      }
    : tab === "quotes"
      ? {
          href: `${Routes.POS}?draft=quote`,
          label: labels.quotes,
          icon: FilePlus2,
        }
      : tab === "bookings"
        ? {
            href: Routes.POS,
            label: labels.bookings,
            icon: ClipboardList,
          }
        : tab === "orders"
          ? {
              href: Routes.POS,
              label: labels.orders,
              icon: ShoppingCart,
            }
          : null;

  if (!action) return null;
  const Icon = action.icon;

  return (
    <Link
      href={action.href}
      aria-label={action.label}
      className={cn(
        buttonVariants({ size: "default" }),
        // On phones the create action sits beside search/filter as the iOS "+" button.
        "min-w-11 shrink-0 rounded-lg px-3.5 font-semibold max-lg:hidden lg:min-w-0",
      )}
    >
      <Icon className="size-4" />
      <span className="hidden sm:inline">{action.label}</span>
    </Link>
  );
}
