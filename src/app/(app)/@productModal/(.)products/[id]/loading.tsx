/**
 * Desktop: holds the modal box in place while the product detail loads.
 * Opening a product from another modal (order/purchase detail) changes the URL
 * at once, which unmounts that modal; without this the page underneath flashed
 * uncovered until the product modal arrived. Same overlay and frame size as
 * ProductModalFrame. Phones show MobilePendingPushHost instead.
 */
export default function ProductDetailModalLoading() {
  return (
    <div
      aria-busy="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-5 backdrop-blur-[2px] max-lg:hidden"
    >
      <div className="flex h-[min(92dvh,920px)] w-full max-w-[1600px] flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border-soft px-6 py-3">
          <div className="min-w-0 space-y-2 py-0.5">
            <div className="h-5 w-72 animate-pulse rounded bg-surface-2" />
            <div className="h-4 w-28 animate-pulse rounded bg-surface-2" />
          </div>
          <div className="size-9 shrink-0 rounded-lg" />
        </div>
        <div className="flex gap-6 border-b border-border-soft px-6 py-3">
          {[72, 96, 64, 56, 120].map((width) => (
            <div key={width} className="h-4 animate-pulse rounded bg-surface-2" style={{ width }} />
          ))}
        </div>
        <div className="flex min-h-0 flex-1 gap-6 p-6">
          <div className="size-40 shrink-0 animate-pulse rounded-xl bg-surface-2" />
          <div className="min-w-0 flex-1 space-y-4">
            <div className="h-6 w-1/3 animate-pulse rounded bg-surface-2" />
            <div className="h-4 w-1/5 animate-pulse rounded bg-surface-2" />
            <div className="grid grid-cols-4 gap-6 pt-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="space-y-2">
                  <div className="h-3 w-16 animate-pulse rounded bg-surface-2" />
                  <div className="h-4 w-24 animate-pulse rounded bg-surface-2" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
