"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, Package } from "lucide-react";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { MobileListSection, MobileTopBar } from "@/components/mobile-ui";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { formatCurrency, formatNumber } from "@/lib/utils";

function DetailRow({ label, value, caption }: { label: React.ReactNode; value: React.ReactNode; caption?: React.ReactNode }) {
  return (
    <div className="group flex min-h-[52px] items-center pl-ios-inset">
      <div className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 border-b border-border py-2.5 pr-ios-inset group-last:border-b-0">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] leading-[22px] text-ios-label">{label}</span>
          {caption && <span className="mt-0.5 block text-[12px] leading-4 text-ios-label-secondary">{caption}</span>}
        </span>
        <span className="shrink-0 text-right text-[17px] leading-[22px] text-ios-label-secondary tabular-nums">{value}</span>
      </div>
    </div>
  );
}

/** Read-only product detail from the on-device Product Catalog (offline shell). */
export function OfflineProductDetail({ productId, showCost, onBack }: { productId: string; showCost: boolean; onBack: () => void }) {
  const t = useTranslations();
  const catalog = useProductCatalog();
  const [imageFailed, setImageFailed] = useState(false);
  const products = catalog.snapshot?.products ?? catalog.products;
  const product = useMemo(() => products.find((item) => item.id === productId) ?? null, [products, productId]);
  const warehouseNames = useMemo(
    () => new Map((catalog.snapshot?.warehouses ?? []).map((warehouse) => [warehouse.id, warehouse.name])),
    [catalog.snapshot?.warehouses],
  );

  const back = (
    <button
      type="button"
      onClick={onBack}
      aria-label={t("common.back")}
      data-button-radius="pill"
      className="-ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-full pr-2 text-[17px] text-ios-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ios-accent"
    >
      <ChevronLeft className="size-7" strokeWidth={2.2} aria-hidden="true" />
      {t("nav.mobileInventory")}
    </button>
  );

  if (!product) {
    if (catalog.status === "loading") return null;
    return (
      <>
        <MobileTopBar title={t("offline.detail.overview")} leading={back} className="pt-0" />
        <p className="px-ios-inset py-8 text-center text-sm text-ios-label-secondary">{t("offline.productNotFound")}</p>
      </>
    );
  }

  const image = !imageFailed && Array.isArray(product.imageUrls) && typeof product.imageUrls[0] === "string" ? product.imageUrls[0] : null;
  const prices = [
    { key: "retail", label: t("pos.priceBook.retail"), value: product.retailPrice },
    { key: "wholesale", label: t("pos.priceBook.wholesale"), value: product.wholesalePrice },
    { key: "contractor", label: t("pos.priceBook.contractor"), value: product.contractorPrice },
    { key: "agent", label: t("pos.priceBook.agent"), value: product.agentPrice },
    ...(showCost ? [{ key: "cost", label: t("offline.detail.costPrice"), value: product.costPrice }] : []),
  ].filter((price) => price.value != null && price.value !== "");
  const stockRows = product.warehouseStock ?? [];
  const totalStock = product.totalStock ?? String(stockRows.reduce((sum, row) => sum + Number(row.quantity || 0), 0));
  const extraUnits = product.units.filter((unit) => unit.unitName !== product.baseUnit);

  return (
    <div className="pb-6">
      <MobileTopBar title={productDisplayName(product)} subtitle={t("offline.readOnly")} leading={back} className="pt-0 [&_h1]:whitespace-normal [&_h1]:text-[26px] [&_h1]:leading-8" />
      <div className="space-y-4 px-ios-inset">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote product media, may be unavailable offline
          <img src={image} alt="" onError={() => setImageFailed(true)} className="aspect-square w-full max-w-xs rounded-[26px] bg-surface object-contain" />
        ) : (
          <div className="grid aspect-[3/1] w-full place-items-center rounded-[26px] bg-surface text-ios-label-tertiary">
            <Package className="size-10" aria-hidden="true" />
          </div>
        )}

        <MobileListSection title={t("offline.detail.overview")}>
          <DetailRow label={t("offline.detail.sku")} value={product.sku} />
          {product.barcode && <DetailRow label={t("offline.detail.barcode")} value={product.barcode} />}
          {product.categoryName && <DetailRow label={t("offline.detail.category")} value={product.categoryName} />}
          {product.brandName && <DetailRow label={t("offline.detail.brand")} value={product.brandName} />}
          {product.location && <DetailRow label={t("offline.detail.location")} value={product.location} />}
        </MobileListSection>

        {prices.length > 0 && (
          <MobileListSection title={t("offline.detail.prices")}>
            {prices.map((price) => (
              <DetailRow key={price.key} label={price.label} value={`${formatCurrency(price.value!)}/${product.baseUnit}`} />
            ))}
          </MobileListSection>
        )}

        <MobileListSection title={t("offline.detail.units")}>
          <DetailRow label={product.baseUnit} value={t("offline.detail.baseUnit")} />
          {extraUnits.map((unit) => (
            <DetailRow
              key={unit.unitName}
              label={unit.unitName}
              caption={`= ${formatNumber(unit.multiplier)} ${product.baseUnit}`}
              value={unit.priceOverride ? formatCurrency(unit.priceOverride) : ""}
            />
          ))}
        </MobileListSection>

        <MobileListSection title={t("offline.detail.stock")}>
          {product.isStockManaged ? (
            <>
              <DetailRow label={t("offline.detail.totalStock")} value={`${formatNumber(totalStock)} ${product.baseUnit}`} />
              {stockRows.map((row) => (
                <DetailRow
                  key={row.warehouseId}
                  label={warehouseNames.get(row.warehouseId) ?? row.warehouseId}
                  caption={Number(row.reserved) > 0 ? t("offline.detail.reserved", { qty: formatNumber(row.reserved) }) : undefined}
                  value={formatNumber(row.quantity)}
                />
              ))}
            </>
          ) : (
            <DetailRow label={t("offline.detail.notStockManaged")} value="" />
          )}
        </MobileListSection>
      </div>
    </div>
  );
}
