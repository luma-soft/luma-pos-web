import { useTranslations } from "next-intl";

/**
 * Shown at once while /pos renders on the server (its data load is the
 * heaviest of the app). Same frame as PosClient: on phones the catalog column
 * with search, customer/price-book row, cart lines and the fixed POSBottomBar;
 * from lg the order lines on the left and the 560px cart panel on the right.
 */
export default function PosLoading() {
  const t = useTranslations();
  return (
    <div className="relative flex h-full min-h-0 overflow-hidden" role="status" aria-busy="true">
      <span className="sr-only">{t("common.loading")}</span>

      {/* left: catalog + order lines */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col p-3 sm:p-4 max-lg:bg-canvas max-lg:p-0">
        <div className="mb-3 space-y-2 animate-pulse max-lg:mb-0 max-lg:space-y-3 max-lg:bg-surface max-lg:px-ios-inset max-lg:pt-3">
          {/* draft tabs (desktop) */}
          <div className="flex gap-1.5 max-lg:hidden">
            {[112, 96, 40].map((width, index) => (
              <div key={index} className="h-9 rounded-[10px] bg-surface-2" style={{ width }} />
            ))}
          </div>
          {/* product search + scan */}
          <div className="flex gap-2">
            <div className="h-11 flex-1 rounded-xl bg-surface-2 lg:h-10" />
            <div className="h-11 w-11 rounded-xl bg-surface-2 lg:h-10 lg:w-10" />
          </div>
          {/* customer and price book (phones) */}
          <div className="-mx-ios-inset flex items-center gap-[18px] border-b border-border px-ios-inset pb-3 lg:hidden">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="size-5 shrink-0 rounded-full bg-surface-2" />
              <div className="h-4 flex-1 rounded bg-surface-2" />
            </div>
            <div className="h-4 min-w-0 flex-1 rounded bg-surface-2" />
          </div>
        </div>

        <div className="flex-1 animate-pulse space-y-2 max-lg:space-y-0 max-lg:px-ios-inset">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-xl border border-border-soft bg-surface p-3 max-lg:rounded-none max-lg:border-0 max-lg:border-b max-lg:border-border max-lg:bg-transparent max-lg:px-0 max-lg:py-ios-row"
            >
              <div className="size-[60px] shrink-0 rounded-[14px] bg-surface-2" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-3/4 rounded bg-surface-2" />
                <div className="h-3 w-1/3 rounded bg-surface-2" />
              </div>
              <div className="h-5 w-20 shrink-0 rounded bg-surface-2" />
            </div>
          ))}
        </div>

        {/* POSBottomBar (phones) */}
        <div className="fixed inset-x-0 bottom-(--mobile-tabbar-space) z-50 flex animate-pulse items-center gap-2 border-t border-border bg-surface px-ios-inset py-3 lg:hidden">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="h-3.5 w-16 rounded bg-surface-2" />
            <div className="h-6 w-28 rounded bg-surface-2" />
          </div>
          <span className="h-[52px] w-px shrink-0 bg-border" aria-hidden="true" />
          <div className="size-[54px] shrink-0 rounded-[14px] bg-surface-2" />
          <div className="h-[54px] min-w-0 flex-[1.2] rounded-[14px] bg-surface-2" />
        </div>
      </div>

      {/* right: cart panel (desktop) */}
      <div className="flex w-[560px] shrink-0 animate-pulse flex-col border-l border-border bg-surface max-lg:hidden">
        <div className="flex gap-2 border-b border-border p-3">
          <div className="h-10 flex-1 rounded-lg bg-surface-2" />
          <div className="h-10 w-40 rounded-lg bg-surface-2" />
        </div>
        <div className="flex-1" />
        <div className="space-y-3 border-t border-border p-4">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex justify-between">
              <div className="h-4 w-24 rounded bg-surface-2" />
              <div className="h-4 w-20 rounded bg-surface-2" />
            </div>
          ))}
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((cell) => <div key={cell} className="h-10 rounded-lg bg-surface-2" />)}
          </div>
          <div className="h-12 rounded-xl bg-surface-2" />
        </div>
      </div>
    </div>
  );
}
