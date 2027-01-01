"use client";

import { codeFieldKeyboardProps } from "@/lib/mobile-keyboard";
import { usePhoneLayout } from "@/components/use-phone-layout";

import { settleAction } from "@/lib/settle-action";
import { isPriceBookReadOnly } from "@/lib/pricing/system-price-books";

import { Checkbox } from "@/components/ui/checkbox";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { actionErrorKey } from "@/lib/action-error";
import {
  useForm,
  useFormContext,
  type UseFormRegisterReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Info,
  Link2,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import {
  Form,
  FormField,
  Section,
  Input,
  NumberInput, MoneyInput,
  QuantityInput,
  Select,
  Button,
  Field,
  Heading,
  Textarea,
} from "@/components/ui";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import {
  createProductSchema,
  type CreateProductInput,
  type CreateProductOutput,
} from "@/lib/products/create-product-schema";
import { MultiUnitField } from "./multi-unit-field";
import { UnitPriceConfirmation } from "./unit-price-confirmation";
import { buildUnitPriceReview, normalizeUnitPriceDraft, type UnitPricingSnapshot, type UnitPriceBook } from "@/lib/products/unit-price-edit";
import { AttributesField } from "./attributes-field";
import { withoutBlankAttributeDrafts } from "./variant-child-drafts";
import { VariantChildrenField } from "./variant-children-field";
import { prepareVariantAddition, variantAddFieldLabel } from "@/lib/products/variant-add";
import { normalizeVariantAttributes } from "@/lib/products/variant-model";
import { saveProductVariantGroup } from "@/lib/actions/product-variants";
import {
  createProduct,
  updateProduct,
  updateProductStock,
  createCategory,
  createBrand,
} from "@/lib/actions/products";
import { loadComboProductCandidates } from "@/lib/actions/product-combo-search";
import { Combobox } from "@/components/combobox";
import type { ComboProductCandidate, ProductDetail, ProductFormOptions } from "@/lib/data/products";
import type { PriceBookRow } from "@/lib/data/price-books";
import { AI_WORKFLOW_DRAFT_STORAGE_KEY, tenantStorageKey } from "@/components/ai-assistant/utils";
import { useTenantClientScope } from "@/components/tenant-client-scope";
import { useRefreshAppDataOnReturn } from "@/components/app-data-sync-provider";
import { useDismissProductModalAfterSave } from "@/components/product-modal-frame";
import {
  changedProductStock,
  MIN_STOCK_QUANTITY,
} from "@/lib/products/stock-adjustment";
import {
  PRODUCT_IMAGE_ACCEPT,
  deleteUploadedProductImage,
  managedImageToDeleteImmediately,
  uploadProductImageFiles,
  type ProductImageUploadDraft,
  type UploadedProductImage,
} from "@/lib/images/product-image-upload";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type Tab = "info" | "description" | "variants";

const MAX_IMAGES = 10;
const useFormCtx = () => useFormContext<CreateProductInput>();
const PRODUCT_ORDER_NOTE_SPEC_KEY = "__orderNote";

type AiWorkflowDraft = {
  intent?: string;
  action?: { payload?: Record<string, unknown> };
};

function blankProductValues(
  creationKind: "product" | "service" | "combo",
  requestId: string,
): Partial<CreateProductInput> {
  return {
    sku: "",
    productKind: creationKind,
    barcode: "",
    name: "",
    categoryId: "",
    brandId: "",
    imageUrls: [],
    imageMediaIds: [],
    imageSourceProductIds: [],
    costPrice: 0,
    retailPrice: 0,
    initialStock: 0,
    minLevel: 0,
    maxLevel: 999_999_999,
    weightUnit: "kg",
    dimUnit: "mm",
    baseUnit: creationKind === "combo" ? "combo" : "cái",
    baseUnitDirectSale: true,
    units: [],
    variantContractVersion: 2,
    variantOperation: "create",
    excludedCombinationKeys: [],
    requestId,
    variantChildren: [],
    comboItems: [],
    priceBookPrices: {},
    attributes: [],
    applyToSiblings: {
      enabled: false,
      fields: ["name", "imageUrls"],
    },
    directSale: true,
  };
}

function specsWithOrderNote(
  specs: Record<string, string[]> | null,
  invoiceNote: string | undefined,
) {
  const note = invoiceNote?.trim();
  const next = { ...(specs ?? {}) };
  if (note) next[PRODUCT_ORDER_NOTE_SPEC_KEY] = [note];
  else delete next[PRODUCT_ORDER_NOTE_SPEC_KEY];
  return Object.keys(next).length > 0 ? next : null;
}

const zodProductResolver = zodResolver(createProductSchema);
/** An unfilled "Thêm thuộc tính" row is ignored, not reported as an invalid attribute. */
const productFormResolver: typeof zodProductResolver = (values, context, options) =>
  zodProductResolver({ ...values, attributes: withoutBlankAttributeDrafts(values.attributes ?? []) }, context, options);

export interface NewProductFormProps {
  storeId: string;
  publicMediaBaseUrl: string;
  categories: ProductFormOptions["categories"];
  brands: ProductFormOptions["brands"];
  suppliers?: ProductFormOptions["suppliers"]; // NCC tự gắn khi nhập hàng, không sửa ở form
  priceBooks?: PriceBookRow[];
  mode?: "create" | "edit";
  productId?: string;
  isVariantChild?: boolean;
  siblingCount?: number;
  initialValues?: Partial<CreateProductInput>;
  variantGroup?: ProductDetail["variantGroup"];
  variantTemplateName?: string;
  initialManagedImages?: UploadedProductImage[];
  layout?: "page" | "modal";
  closeHref?: string;
  closeNavigation?: "back" | "push" | "replace";
  cancelNavigation?: "back" | "push" | "replace";
  createdProductReturnTo?: string;
  aiPreview?: boolean;
  creationKind?: "product" | "service" | "combo";
  /** iOS "Biến thể hàng hóa": group editor showing only the variant sections, without tabs. */
  variantsOnly?: boolean;
}

export function NewProductForm({
  categories,
  brands,
  storeId,
  publicMediaBaseUrl,
  priceBooks = [],
  mode = "create",
  productId,
  isVariantChild = false,
  siblingCount = 0,
  initialValues,
  variantGroup,
  variantTemplateName: sourceVariantTemplateName,
  initialManagedImages = [],
  layout = "page",
  closeHref,
  closeNavigation = "push",
  cancelNavigation,
  createdProductReturnTo,
  aiPreview = false,
  creationKind = "product",
  variantsOnly = false,
}: NewProductFormProps) {
  const storageScope = useTenantClientScope();
  const scheduleAppDataRefreshOnReturn = useRefreshAppDataOnReturn();
  const t = useTranslations();
  const isPhone = usePhoneLayout();
  const router = useRouter();
  const dismissProductModalAfterSave = useDismissProductModalAfterSave();
  const [tab, setTab] = useState<Tab>(variantsOnly || initialValues?.variantOperation === "add" ? "variants" : "info");
  // The iOS-style variants screen is phone-only; desktop keeps the tabbed group editor.
  const variantsScreen = variantsOnly && isPhone;
  const [submitIntent, setSubmitIntent] = useState<"save" | "sameType">("save");
  const [formGeneration, setFormGeneration] = useState(0);
  const isEdit = mode === "edit";
  const isModal = layout === "modal";
  const doneHref = closeHref ?? Routes.Products;
  const navigateAfterModal = (href: string) => {
    // Return to the existing detail entry after saving an intercepted editor.
    // Creating another product has a different destination and must navigate.
    if (closeNavigation === "back" && href === doneHref) router.back();
    else if (closeNavigation !== "push") router.replace(href);
    else router.push(href);
  };
  const createdProductHref = (ids: readonly string[]) => {
    if (!createdProductReturnTo || ids.length === 0) return null;
    const url = new URL(createdProductReturnTo, window.location.origin);
    // A variant group creates one sellable SKU per combination; hand all back.
    if (ids.length === 1) url.searchParams.set("createdProductId", ids[0]);
    else url.searchParams.set("createdProductIds", ids.join(","));
    return `${url.pathname}${url.search}${url.hash}`;
  };

  const [requestId] = useState(() => crypto.randomUUID());
  const preparedAttributes = useMemo(() => {
    const attributes = initialValues?.attributes ?? [];
    // Normal SKU editing keeps its selected values. Group/create uses stable axes.
    if (isEdit && !initialValues?.variantGroupId) return attributes;
    try {
      return [...attributes.filter((attribute) => attribute.createsVariants === false), ...normalizeVariantAttributes(attributes.map((attribute) => ({ ...attribute, values: attribute.values ?? [] })))];
    } catch {
      return attributes;
    }
  }, [initialValues, isEdit]);
  const formDefaults: Partial<CreateProductInput> = {
    ...blankProductValues(creationKind, requestId),
    ...initialValues,
    priceBookPrices: Object.fromEntries(Object.entries(initialValues?.priceBookPrices ?? {}).filter(([id]) => priceBooks.some((book) => book.id === id && !book.isDefault && !isPriceBookReadOnly(book)))),
    attributes: preparedAttributes,
  };
  // Baseline for the edit save. `form.formState.defaultValues` is a lazily
  // subscribed proxy that can read back empty in production builds, which
  // silently dropped stock edits ("Tồn kho" saved but never changed).
  const savedDefaults = useRef(formDefaults);
  const form = useForm<CreateProductInput, unknown, CreateProductOutput>({
    resolver: productFormResolver,
    defaultValues: formDefaults,
  });
  const initialPricing = useRef<UnitPricingSnapshot>({
    baseUnit: form.getValues("baseUnit") ?? "cái",
    retailPrice: form.getValues("retailPrice") ?? 0,
    costPrice: form.getValues("costPrice") ?? 0,
    priceBookPrices: { ...form.getValues("priceBookPrices") },
    // RHF mutates nested field values in place. The comparison baseline must
    // not share unit objects with the editable form.
    units: (form.getValues("units") ?? []).map((unit) => ({ ...unit })),
  });
  const [pendingPriceEdit, setPendingPriceEdit] = useState<CreateProductOutput | null>(null);
  const [imageUrlDraft, setImageUrlDraft] = useState("");
  const [imageUrlDraftError, setImageUrlDraftError] = useState<"invalid" | "limit" | null>(null);
  const priceEditResolver = useRef<((value: CreateProductOutput | null) => void) | null>(null);
  const submitting = useRef(false);
  const submitFocus = useRef<HTMLElement | null>(null);
  const restoreSubmitFocus = useRef(false);
  const reviewBooks: UnitPriceBook[] = priceBooks.filter((book) => !book.isDefault && !isPriceBookReadOnly(book)).map((book) => ({
    key: book.id, label: book.name, kind: book.systemType === "list" ? "list" : "custom",
  }));
  const resolvePriceEdit = useCallback((value: CreateProductOutput | null) => {
    const resolve = priceEditResolver.current;
    priceEditResolver.current = null;
    setPendingPriceEdit(null);
    resolve?.(value);
  }, []);
  const cancelPriceEdit = useCallback(() => {
    restoreSubmitFocus.current = true;
    resolvePriceEdit(null);
  }, [resolvePriceEdit]);
  useEffect(() => () => { priceEditResolver.current?.(null); priceEditResolver.current = null; }, []);
  useEffect(() => {
    if (!form.formState.isSubmitting && restoreSubmitFocus.current) {
      restoreSubmitFocus.current = false;
      submitFocus.current?.focus();
    }
  }, [form.formState.isSubmitting]);

  useEffect(() => {
    if (!aiPreview) return;
    try {
      const raw = window.localStorage.getItem(tenantStorageKey(AI_WORKFLOW_DRAFT_STORAGE_KEY, storageScope));
      if (!raw) return;
      const draft = JSON.parse(raw) as AiWorkflowDraft;
      const payload = draft.action?.payload ?? {};
      if (isEdit) {
        const draftProductId = typeof payload.productId === "string" ? payload.productId : null;
        if (draft.intent === "update_product_min_stock" && draftProductId === productId && typeof payload.minStock === "number") {
          form.setValue("minLevel", payload.minStock, { shouldDirty: true });
        }
        return;
      }
      if (draft.intent !== "create_product") return;
      const categoryId = typeof payload.categoryId === "string" && categories.some((category) => category.id === payload.categoryId)
        ? payload.categoryId
        : form.getValues("categoryId");
      savedDefaults.current = {
        ...form.getValues(),
        name: typeof payload.name === "string" ? payload.name : form.getValues("name"),
        sku: typeof payload.sku === "string" ? payload.sku : form.getValues("sku"),
        categoryId,
        costPrice: typeof payload.costPrice === "number" ? payload.costPrice : form.getValues("costPrice"),
        retailPrice: typeof payload.retailPrice === "number" ? payload.retailPrice : form.getValues("retailPrice"),
        baseUnit: typeof payload.baseUnit === "string" ? payload.baseUnit : form.getValues("baseUnit"),
      };
      form.reset({
        ...form.getValues(),
        name: typeof payload.name === "string" ? payload.name : form.getValues("name"),
        sku: typeof payload.sku === "string" ? payload.sku : form.getValues("sku"),
        categoryId,
        costPrice: typeof payload.costPrice === "number" ? payload.costPrice : form.getValues("costPrice"),
        retailPrice: typeof payload.retailPrice === "number" ? payload.retailPrice : form.getValues("retailPrice"),
        baseUnit: typeof payload.baseUnit === "string" ? payload.baseUnit : form.getValues("baseUnit"),
      });
    } catch {
      // Ignore stale or malformed AI drafts; the form remains usable.
    }
  }, [aiPreview, categories, form, isEdit, productId, storageScope]);

  async function onSubmit(values: CreateProductOutput) {
    if (submitting.current) return;

    const pendingImageUrl = imageUrlDraft.trim();
    if (pendingImageUrl) {
      try {
        const parsedUrl = new URL(pendingImageUrl);
        if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error();
      } catch {
        setImageUrlDraftError("invalid");
        setTab("info");
        return;
      }

      if (!values.imageUrls.includes(pendingImageUrl) && values.imageUrls.length >= MAX_IMAGES) {
        setImageUrlDraftError("limit");
        setTab("info");
        return;
      }

      if (!values.imageUrls.includes(pendingImageUrl)) {
        values = {
          ...values,
          imageUrls: [...values.imageUrls, pendingImageUrl],
        };
        form.setValue("imageUrls", values.imageUrls, { shouldDirty: true });
      }
      setImageUrlDraftError(null);
    } else {
      setImageUrlDraftError(null);
    }

    submitting.current = true;
    try {
      try {
        values = normalizeUnitPriceDraft(values);
        values = prepareVariantAddition(values);
      } catch (error) {
        form.setError("root", { message: error instanceof Error ? error.message : "errors.invalidData" });
        if (values.variantOperation === "add") setTab("variants");
        return;
      }
      // Group/variant edits retain their explicit SKU workflow; never propagate
      // a single unit price across different products here.
      if (isEdit && !values.variantGroupId && values.variantChildren.length === 0 && buildUnitPriceReview(initialPricing.current, values, reviewBooks).required) {
        const accepted = await new Promise<CreateProductOutput | null>((resolve) => {
          priceEditResolver.current = resolve;
          setPendingPriceEdit(values);
        });
        if (!accepted) return;
        values = accepted;
      }
      if (pendingImageUrl) setImageUrlDraft("");
      await saveValues(values);
    } catch (error) {
      // A dropped connection or server crash rejects the action call; say so
      // instead of leaving the form as if nothing happened.
      console.error("product save failed", error);
      const key = actionErrorKey(error);
      form.setError("root", { message: key === "common.error" ? "errors.serverError" : key });
    } finally {
      submitting.current = false;
    }
  }

  async function saveValues(values: CreateProductOutput) {
    const deferProductDetailRefresh = isModal && closeNavigation === "back"
      && doneHref.startsWith("/products/") && submitIntent === "save";
    if (values.variantGroupId || values.variantChildren.length > 0) {
      const result = await settleAction(saveProductVariantGroup(values, {
        deferInventoryRefresh: isModal,
        deferProductDetailRefresh,
      }));
      if (!result.ok) { form.setError("root", { message: result.error }); return; }
      if (isModal && !createdProductReturnTo) {
        scheduleAppDataRefreshOnReturn(Routes.Inventory);
      }
      if (deferProductDetailRefresh) {
        scheduleAppDataRefreshOnReturn(new URL(doneHref, window.location.origin).pathname);
      }
      if (!isEdit && submitIntent === "sameType") {
        navigateAfterModal(sameTypeHref(result.data.createdProductId ?? result.data.id));
        return;
      }
      const href =
        submitIntent === "sameType"
          ? sameTypeHref(result.data.id)
          : createdProductHref(result.data.createdProductIds.length ? result.data.createdProductIds : [result.data.id]) ?? (isModal ? doneHref : Routes.product(result.data.id));
      if (isModal && submitIntent === "save" && !deferProductDetailRefresh) dismissProductModalAfterSave?.();
      navigateAfterModal(href);
      return;
    }
    if (isEdit && productId) {
      const defaults = createProductSchema.safeParse(savedDefaults.current);
      const stockAdjustment = changedProductStock(
        values.currentStock, savedDefaults.current.currentStock,
      );
      // `dimUnit` has a form default even when no dimensions are set. Do not
      // let that default turn an unrelated product edit into a partial
      // dimensions update rejected by the server.
      const dimensionsEdited = [values.width, values.length, values.thickness]
        .some((value) => value !== undefined);
      // Compare every parsed field, not dirtyFields (programmatic edits may not
      // mark dirty). Any metadata/image/unit edit keeps the full save path.
      const stockOnly = stockAdjustment && defaults.success &&
        !values.applyToSiblings.enabled &&
        JSON.stringify({ ...values, currentStock: undefined }) ===
          JSON.stringify({ ...defaults.data, currentStock: undefined });
      const specs =
        values.attributes.length > 0
          ? Object.fromEntries(
              values.attributes
                .filter((a) => a.name.trim())
                .map((a) => [a.name, a.values]),
            )
          : null;
      const variantIdentityValues = variantGroup?.attributes.flatMap((groupAttribute) => {
        const attribute = values.attributes.find((candidate) => candidate.attributeId === groupAttribute.attributeId);
        return attribute?.values.length === 1 && attribute.valueIds?.length === 1
          ? [{ attributeId: groupAttribute.attributeId, optionValueId: attribute.valueIds[0], value: attribute.values[0] }]
          : [];
      }) ?? [];
      const identityChanged = variantIdentityValues.some((identity) => {
        const initialAttribute = initialValues?.attributes?.find((attribute) => attribute.attributeId === identity.attributeId);
        return initialAttribute?.values?.[0]?.trim().replace(/\s+/g, " ") !== identity.value.trim().replace(/\s+/g, " ");
      });
      const variantIdentity = productId && variantGroup?.members.some((member) => member.id === productId)
        && identityChanged
        && variantIdentityValues.length === variantGroup.attributes.length
        ? { groupId: variantGroup.id, revision: variantGroup.revision, values: variantIdentityValues }
        : undefined;
      const refreshOptions = {
        deferInventoryRefresh: isModal,
        deferProductDetailRefresh,
      };
      const res = stockOnly
        ? await settleAction(updateProductStock({ id: productId, stockAdjustment }, refreshOptions))
        : await settleAction(updateProduct({
          id: productId,
          productKind: values.productKind,
          sku: values.sku?.trim() || "",
          barcode: values.barcode,
          name: values.name,
          categoryId: values.categoryId,
          brandId: values.brandId,
          baseUnit: values.baseUnit,
          baseUnitDirectSale: values.baseUnitDirectSale,
          costPrice: values.costPrice,
          retailPrice: values.retailPrice,
          wholesalePrice: values.wholesalePrice ?? null,
          contractorPrice: values.contractorPrice ?? null,
          agentPrice: values.agentPrice ?? null,
          priceBookPrices: values.priceBookPrices,
          location: values.location,
          description: values.description,
          imageUrls: values.imageUrls,
          imageMediaIds: values.imageMediaIds,
          comboItems: values.comboItems,
          isActive: values.directSale,
          specs: specsWithOrderNote(specs, values.invoiceNote),
          variantIdentity,
          applyToSiblings: values.applyToSiblings,
          units: values.units,
          weight: values.weight,
          weightUnit: values.weightUnit,
          width: dimensionsEdited ? values.width : undefined,
          length: dimensionsEdited ? values.length : undefined,
          thickness: dimensionsEdited ? values.thickness : undefined,
          dimUnit: dimensionsEdited ? values.dimUnit : undefined,
          minLevel: values.minLevel,
          stockAdjustment,
        }, refreshOptions));
      if (res.ok) {
        if (isModal) {
          scheduleAppDataRefreshOnReturn(Routes.Inventory);
        }
        if (deferProductDetailRefresh) {
          scheduleAppDataRefreshOnReturn(new URL(doneHref, window.location.origin).pathname);
        }
        const href =
          submitIntent === "sameType"
            ? sameTypeHref(productId)
            : isModal
              ? doneHref
              : Routes.product(productId);
        if (isModal && submitIntent === "save" && !deferProductDetailRefresh) dismissProductModalAfterSave?.();
        if (isModal) navigateAfterModal(href);
        else router.push(href);
        return;
      }
      form.setError("root", { message: res.error });
      return;
    }
    const res = await settleAction(createProduct(values));
    if (res.ok) {
      if (submitIntent === "sameType") {
        resetForNextProduct();
        router.refresh();
        return;
      }
      if (isModal) dismissProductModalAfterSave?.();
      navigateAfterModal(createdProductHref([res.data.id]) ?? doneHref);
      return;
    }
    form.setError("root", { message: res.error });
  }

  function resetForNextProduct() {
    const nextValues = blankProductValues(creationKind, crypto.randomUUID());
    form.reset(nextValues);
    savedDefaults.current = nextValues;
    setImageUrlDraft("");
    setImageUrlDraftError(null);
    initialPricing.current = {
      baseUnit: nextValues.baseUnit ?? "cái",
      retailPrice: 0,
      costPrice: 0,
      priceBookPrices: {},
      units: [],
    };
    setTab("info");
    setSubmitIntent("save");
    setFormGeneration((generation) => generation + 1);
  }

  function sameTypeHref(id: string) {
    if (!isModal) return Routes.productSameType(id);
    if (createdProductReturnTo) return Routes.productSameTypeForReturn(createdProductReturnTo, id);
    const [path, query = ""] = doneHref.split("?");
    const sp = new URLSearchParams(query);
    sp.set("tab", "products");
    sp.set("productModal", "sameType");
    sp.set("sameTypeAs", id);
    return `${path || Routes.Inventory}?${sp.toString()}`;
  }

  const close = () => {
    if (isModal && cancelNavigation !== "back") dismissProductModalAfterSave?.();
    if (cancelNavigation === "back") router.back();
    else if (cancelNavigation === "replace") router.replace(doneHref);
    else navigateAfterModal(doneHref);
  };

  const productKind = form.watch("productKind") ?? "product";
  const groupEditing = Boolean(form.watch("variantGroupId"));
  const groupAdding = groupEditing && form.watch("variantOperation") === "add";
  const variantTemplateName = groupAdding
    ? form.watch("name") || sourceVariantTemplateName
    : sourceVariantTemplateName;
  const groupManaging = groupEditing && !groupAdding;
  const variantEnabled = productKind === "product" && (!isEdit || groupEditing);
  const hasVariants = variantEnabled && withoutBlankAttributeDrafts(form.watch("attributes") ?? []).some((attribute) => attribute.createsVariants !== false);
  const rawError = form.formState.errors.root?.message ?? form.formState.errors.variantChildren?.message ?? form.formState.errors.attributes?.message;
  const displayError = rawError && rawError.includes(".") && !rawError.includes(" ") ? t(rawError) : rawError;

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      onInvalidSubmit={(errors) => {
        if (tab === "info") return;
        const infoFields = [
          "productKind",
          "sku",
          "barcode",
          "name",
          "categoryId",
          "brandId",
          "imageUrls",
          "imageMediaIds",
          "imageSourceProductIds",
          "costPrice",
          "retailPrice",
          "wholesalePrice",
          "contractorPrice",
          "agentPrice",
          "vatRate",
          "shelfLifeDays",
          "priceBookPrices",
          "initialStock",
          "currentStock",
          "minLevel",
          "maxLevel",
          "location",
          "weight",
          "width",
          "length",
          "thickness",
          "comboItems",
        ] as const;
        if (infoFields.some((field) => errors[field])) setTab("info");
      }}
      onSubmitCapture={(event) => {
        const trigger = (event.nativeEvent as SubmitEvent).submitter;
        submitFocus.current = trigger instanceof HTMLElement ? trigger : document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }}
      className={cn(
        "flex flex-col space-y-0",
        isModal
          ? "h-full min-h-0 bg-surface"
          : "min-h-dvh bg-slate-50 dark:bg-slate-950",
      )}
    >
      <header className={cn(
        "z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6 lg:gap-3",
        // Phones: ProductEditorView's bar — capsule Hủy / Lưu around a centred title.
        "max-lg:border-0 max-lg:bg-canvas max-lg:pt-[calc(0.5rem+env(safe-area-inset-top))] dark:max-lg:bg-canvas",
        !isModal && "sticky top-(--keyboard-pan)",
      )}>
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none lg:gap-3">
          <Button type="button" variant="ghost" onClick={close} tx="common.cancel"
            data-button-radius="pill"
            className="min-h-11 shrink-0 rounded-full border border-black/[0.06] bg-surface/90 px-4 text-[17px] text-ios-accent shadow-[0_2px_10px_rgb(0_0_0/0.08)] backdrop-blur-md hover:bg-surface dark:border-white/10 lg:hidden" />
          {!isModal && (
            <Button type="button" variant="ghost" size="iconSm" onClick={close}
              aria-label={t("common.back")} className="hidden h-9 w-9 shrink-0 rounded-xl lg:inline-flex">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          <Heading
            id={isModal ? "product-editor-title" : undefined}
            as="h1" size="lg"
            className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold lg:text-left lg:text-lg"
            text={variantsScreen ? t("mobile.products.variantsTitle") : groupEditing ? (groupAdding ? "Thêm hàng hóa cùng loại" : "Sửa nhóm biến thể") : isPhone && productKind === "product"
              ? t(isEdit ? "mobile.products.editTitle" : "mobile.products.createTitle")
              : t(isEdit ? `products.kind.editTitles.${productKind}` : `products.kind.createTitles.${productKind}`)}
          />
        </div>
        <Button type="submit"
          loading={form.formState.isSubmitting && submitIntent === "save"}
          loadingMode="replace"
          disabled={form.formState.isSubmitting && submitIntent !== "save"}
          onClick={() => setSubmitIntent("save")} tx="common.save"
          variant="ghost" data-button-radius="pill"
          className="min-h-11 shrink-0 rounded-full border border-black/[0.06] bg-surface/90 px-4 text-[17px] text-ios-accent shadow-[0_2px_10px_rgb(0_0_0/0.08)] backdrop-blur-md hover:bg-surface dark:border-white/10 font-semibold lg:hidden" />
        {isModal ? (
          <div className="hidden lg:block">
            <Button type="button" variant="ghost" size="iconSm"
              onClick={close} aria-label={t("common.close")}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="hidden lg:contents">
            <FormActions
              loading={form.formState.isSubmitting}
              submitIntent={submitIntent}
              showDirectSale={!groupManaging && (!hasVariants || groupAdding)}
              registerDirectSale={form.register("directSale")}
              onCancel={close} onIntent={setSubmitIntent} isEdit={isEdit}
              createVariantAfterSave={isEdit && productKind === "product"}
            />
          </div>
        )}
      </header>

      {!variantsScreen && <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6">
        <div className="flex items-end gap-0 lg:gap-6 overflow-x-auto">
          {(["info", ...(productKind === "product" ? ["variants" as const] : []), "description"] as Tab[]).map((tk) => (
            <button
              key={tk}
              type="button"
              onClick={() => setTab(tk)}
              aria-current={tab === tk ? "step" : undefined}
              title={t(`products.tabs.${tk}`)}
              className={cn(
                "min-h-12 min-w-0 flex-1 whitespace-nowrap border-b-2 px-1 py-2 text-center text-[13px] font-semibold transition-colors min-[390px]:text-sm max-lg:text-[13px] lg:min-h-11 lg:min-w-11 lg:flex-none lg:py-3 lg:text-sm lg:font-medium",
                tab === tk
                  ? "border-primary-600 text-primary-600"
                  : "border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400",
              )}
            >
              <span className="lg:hidden">{t(`mobile.products.tabs.${tk}`)}</span>
              <span className="max-lg:hidden">{t(`products.tabs.${tk}`)}</span>
            </button>
          ))}
        </div>
      </div>}

      {rawError && (
        <div className="bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 px-4 sm:px-6 py-2 text-sm text-red-700 dark:text-red-400">
          {displayError}
        </div>
      )}

      <div
        className={cn(
          "min-h-0 flex-1 overflow-auto overscroll-contain p-4 sm:p-6 w-full space-y-4",
          isModal ? "mx-auto max-w-none" : "mx-auto max-w-5xl",
        )}
      >
        {variantsScreen && <VariantGroupSummary name={variantGroup?.name ?? form.watch("name")} skuCount={variantGroup?.count ?? variantGroup?.members.length ?? 0} />}
        {groupEditing && !variantsScreen && <div className="rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-800">
          <p className="font-semibold">{groupAdding ? "Thêm hàng hóa cùng loại" : "Sửa nhóm biến thể"}: {groupAdding ? variantTemplateName ?? form.watch("name") : variantGroup?.name ?? form.watch("name")}</p>
          <p className="mt-1">{groupAdding ? "Thông tin đang được sao chép từ biến thể mới nhất. Bạn có thể sửa cho hàng mới; cấu trúc thuộc tính của nhóm được giữ nguyên." : "Nội dung riêng của từng SKU được giữ nguyên khi chỉnh cấu trúc nhóm."}</p>
        </div>}
        {tab === "info" && (
          <InfoTab
            key={`info-${formGeneration}`}
            storeId={storeId}
            publicMediaBaseUrl={publicMediaBaseUrl}
            categories={categories}
            brands={brands}
            priceBooks={priceBooks}
            mode={mode}
            creationKind={creationKind}
            initialManagedImages={initialManagedImages}
            groupEditing={groupEditing}
            imageUrlDraft={imageUrlDraft}
            imageUrlDraftError={imageUrlDraftError}
            onImageUrlDraftChange={(value) => {
              setImageUrlDraft(value);
              setImageUrlDraftError(null);
            }}
          />
        )}
        {tab === "variants" && (
          <VariantsTab
            key={`variants-${formGeneration}`}
            isEdit={isEdit}
            isVariantChild={isVariantChild}
            siblingCount={siblingCount}
            groupEditing={groupEditing}
            groupId={variantGroup?.id}
            variantsOnly={variantsScreen}
          />
        )}
        <VariantChildrenField key={`variant-children-${formGeneration}`} visible={tab === "variants"} enabled={variantEnabled && !groupAdding} layout={variantsScreen ? "ios" : "default"} />
        {tab === "description" && <DescriptionTab />}
        {hasVariants && !groupEditing && tab === "info" && <p className="text-sm text-slate-500">Giá chung dùng cho SKU mới. Nhập giá và tồn từng biến thể tại tab Đơn vị & thuộc tính.</p>}
      </div>

      <footer className={cn(
        "shrink-0 border-t border-border bg-surface px-4 py-2 pb-[calc(.5rem+env(safe-area-inset-bottom))] sm:px-6",
        !isModal && "lg:hidden",
        // Like iOS, the variants screen saves from the header button only on phones.
        variantsScreen && "max-lg:hidden",
        isModal && "lg:py-3 lg:pb-3",
      )}>
        <MobileProductSaveOptions
          loading={form.formState.isSubmitting} submitIntent={submitIntent}
          showDirectSale={!groupManaging && (!hasVariants || groupAdding)}
          directSale={Boolean(form.watch("directSale"))}
          onDirectSaleChange={(checked) => form.setValue("directSale", checked, { shouldDirty: true })}
          onIntent={setSubmitIntent} isEdit={isEdit}
          createVariantAfterSave={isEdit && productKind === "product"}
        />
        {isModal && <div className="hidden lg:block">
          <FormActions
            loading={form.formState.isSubmitting} submitIntent={submitIntent}
            showDirectSale={!groupManaging && (!hasVariants || groupAdding)}
            registerDirectSale={form.register("directSale")}
            onCancel={close} onIntent={setSubmitIntent} isEdit={isEdit}
            createVariantAfterSave={isEdit && productKind === "product"}
            align="footer"
          />
        </div>}
      </footer>
      {pendingPriceEdit && <UnitPriceConfirmation name={pendingPriceEdit.name} before={initialPricing.current} draft={pendingPriceEdit} books={reviewBooks}
        siblingScope={pendingPriceEdit.applyToSiblings.enabled ? { count: siblingCount, pricing: pendingPriceEdit.applyToSiblings.fields.includes("pricing"), units: pendingPriceEdit.applyToSiblings.fields.includes("units") } : undefined}
        onCancel={cancelPriceEdit} onConfirm={resolvePriceEdit} />}
    </Form>
  );
}

/** Native-style mobile save toolbar; web-only advanced actions are kept available. */
function MobileProductSaveOptions({
  loading, submitIntent, showDirectSale, directSale, onDirectSaleChange, onIntent,
  isEdit, createVariantAfterSave,
}: {
  loading: boolean;
  submitIntent: "save" | "sameType";
  showDirectSale: boolean;
  directSale: boolean;
  onDirectSaleChange: (checked: boolean) => void;
  onIntent: (intent: "save" | "sameType") => void;
  isEdit: boolean;
  createVariantAfterSave: boolean;
}) {
  const t = useTranslations();
  return (
    <details className="group lg:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 [&::-webkit-details-marker]:hidden">
        <span>{t("products.moreSaveOptions")}</span>
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 pb-2 pt-1">
        {showDirectSale && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={directSale} onChange={(event) => onDirectSaleChange(event.target.checked)} />
          <span>{t("products.directSale")}</span>
        </label>}
        <Button type="submit" variant="secondary"
          loading={loading && submitIntent === "sameType"} loadingMode="replace"
          disabled={loading && submitIntent !== "sameType"}
          onClick={() => onIntent("sameType")}
          tx={createVariantAfterSave ? "products.saveAndCreateVariant" : isEdit ? "products.saveAndCreateSameType" : "products.saveAndCreate"}
          className="min-h-11 w-full" />
      </div>
    </details>
  );
}

function FormActions({
  loading,
  submitIntent,
  registerDirectSale,
  onCancel,
  onIntent,
  showDirectSale = true,
  isEdit,
  createVariantAfterSave = false,
  align = "header",
}: {
  loading: boolean;
  submitIntent: "save" | "sameType";
  registerDirectSale: UseFormRegisterReturn<"directSale">;
  onCancel: () => void;
  onIntent: (intent: "save" | "sameType") => void;
  isEdit: boolean;
  createVariantAfterSave?: boolean;
  showDirectSale?: boolean;
  align?: "header" | "footer";
}) {
  const t = useTranslations();
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2",
        align === "footer" && "grid grid-cols-1 sm:flex sm:justify-between",
      )}
    >
      {showDirectSale && <label className="flex min-h-11 min-w-11 cursor-pointer items-center gap-2 text-sm lg:min-h-0 lg:min-w-0">
        <Checkbox
          {...registerDirectSale}
        />
        <span>{t("products.directSale")}</span>
      </label>}
      <div
        className={cn(
          "ml-auto flex flex-wrap items-center gap-2",
          align === "footer" && "grid w-full grid-cols-2 sm:ml-auto sm:flex sm:w-auto",
        )}
      >
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          tx="common.cancel"
          className={align === "footer" ? "order-1 w-full sm:order-none sm:w-auto" : undefined}
        />
        <Button
          type="submit"
          variant="secondary"
          loading={loading && submitIntent === "sameType"}
          loadingMode="replace"
          disabled={loading && submitIntent !== "sameType"}
          onClick={() => onIntent("sameType")}
          tx={createVariantAfterSave ? "products.saveAndCreateVariant" : isEdit ? "products.saveAndCreateSameType" : "products.saveAndCreate"}
          className={align === "footer" ? "order-3 col-span-2 w-full sm:order-none sm:w-auto" : undefined}
        />
        <Button
          type="submit"
          loading={loading && submitIntent === "save"}
          loadingMode="replace"
          disabled={loading && submitIntent !== "save"}
          onClick={() => onIntent("save")}
          tx="common.save"
          className={align === "footer" ? "order-2 w-full sm:order-none sm:w-auto" : undefined}
        />
      </div>
    </div>
  );
}

function InfoTab({
  storeId,
  publicMediaBaseUrl,
  categories,
  brands,
  priceBooks,
  initialManagedImages,
  groupEditing,
  imageUrlDraft,
  imageUrlDraftError,
  onImageUrlDraftChange,
}: NewProductFormProps & {
  groupEditing: boolean;
  imageUrlDraft: string;
  imageUrlDraftError: "invalid" | "limit" | null;
  onImageUrlDraftChange: (value: string) => void;
}) {
  const { watch } = useFormCtx();
  const productKind = watch("productKind") ?? "product";
  const groupAdding = groupEditing && watch("variantOperation") === "add";
  const groupManaging = groupEditing && !groupAdding;
  const isPhone = usePhoneLayout();
  // Phones: ProductEditorView's flat sections — hairline, bold title, always open.
  const sectionClass = cn(
    "rounded-none border-x-0 border-b-0 shadow-none",
    "max-lg:bg-transparent max-lg:[&>div:first-child]:px-0 max-lg:[&>div:first-child]:pb-3 max-lg:[&>div:first-child]:pt-4",
    "max-lg:[&>div:first-child>div>div:first-child]:text-[20px] max-lg:[&>div:first-child>div>div:first-child]:font-bold",
    "max-lg:[&>div:last-child]:border-t-0 max-lg:[&>div:last-child]:px-0 max-lg:[&>div:last-child>div]:pt-0",
  );
  return (
    <div className="grid grid-cols-1 items-start gap-6 max-lg:flex max-lg:flex-col max-lg:items-stretch max-lg:gap-5 lg:grid-cols-[minmax(0,1fr)_240px]">
      <div className="min-w-0 space-y-5 max-lg:contents">
        <div className="max-lg:order-1"><BasicInfoSection categories={categories} brands={brands} groupEditing={groupManaging} /></div>
        {productKind === "combo" && <div className="max-lg:order-3"><ComboItemsField /></div>}
        {!groupManaging && <Section
          titleTx={isPhone ? "mobile.products.sections.pricing" : "products.sections.pricing"}
          collapsible={!isPhone}
          className={cn(sectionClass, "max-lg:order-4")}
        >
          <PricingFields priceBooks={priceBooks ?? []} />
        </Section>}
        {productKind === "product" && (
          <>
            <Section
              titleTx="products.sections.stock"
              collapsible={!isPhone}
              className={cn(sectionClass, "max-lg:order-5")}
            >
              <StockFields />
            </Section>
            {!groupManaging && <Section
              titleTx="products.sections.physical"
              descriptionTx="products.sections.physicalDesc"
              defaultOpen={false}
              collapsible={!isPhone}
              className={cn(sectionClass, "max-lg:order-6")}
            >
              <PhysicalFields />
            </Section>}
          </>
        )}
      </div>
      {/* Phones: images sit right after the basic fields, as in ProductEditorView. */}
      <aside className="min-w-0 border-t border-border pt-5 max-lg:order-2 max-lg:border-t-0 max-lg:pt-0 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
        <ImageUploadGrid
          storeId={storeId}
          publicMediaBaseUrl={publicMediaBaseUrl}
          initialManagedImages={initialManagedImages ?? []}
          imageUrlDraft={imageUrlDraft}
          imageUrlDraftError={imageUrlDraftError}
          onImageUrlDraftChange={onImageUrlDraftChange}
        />
      </aside>
    </div>
  );
}

function ComboItemsField() {
  const t = useTranslations();
  const { watch, setValue, formState } = useFormCtx();
  const items = watch("comboItems") ?? [];
  const currentCostPrice = Number(watch("costPrice") ?? 0);
  const [candidatesById, setCandidatesById] = useState<Map<string, ComboProductCandidate>>(() => new Map());
  const [resultIds, setResultIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const requestSequence = useRef(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentQuery = useRef("");
  const nextOffset = useRef(0);
  const hasMoreRef = useRef(false);
  const loadingRef = useRef(false);
  const resolvedSelectionKeys = useRef(new Set<string>());
  const pendingSelectionKeys = useRef(new Set<string>());
  const selectedKey = [...new Set(items.map((item) => item.productId))].sort().join(",");
  const selectedIds = selectedKey ? selectedKey.split(",") : [];
  const selectedIdsSet = new Set(selectedIds);

  const runCandidateRequest = useCallback(async (
    query: string,
    offset: number,
    append: boolean,
    includeCandidates: boolean,
    sequence: number,
    requestSelectedIds: string[],
  ) => {
    try {
      const result = await loadComboProductCandidates({
        query,
        offset,
        selectedIds: requestSelectedIds,
        includeCandidates,
      });
      if (sequence !== requestSequence.current) return false;
      if (!result.ok) {
        if (includeCandidates && !append) {
          setResultIds([]);
          hasMoreRef.current = false;
          setHasMore(false);
        }
        return false;
      }

      const { rows, selectedRows, hasMore: nextHasMore } = result.data;
      setCandidatesById((current) => {
        const next = new Map(current);
        for (const product of [...selectedRows, ...rows]) next.set(product.id, product);
        return next;
      });

      if (includeCandidates) {
        const pageIds = rows.map((product) => product.id);
        setResultIds((current) => {
          const merged = append ? [...current, ...pageIds] : pageIds;
          return [...new Set(merged)];
        });
        nextOffset.current = offset + rows.length;
        hasMoreRef.current = nextHasMore;
        setHasMore(nextHasMore);
      }
      return true;
    } catch {
      if (sequence === requestSequence.current && includeCandidates && !append) {
        setResultIds([]);
        hasMoreRef.current = false;
        setHasMore(false);
      }
      return false;
    } finally {
      if (sequence === requestSequence.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, []);

  function onSearchChange(query: string) {
    currentQuery.current = query;
    nextOffset.current = 0;
    hasMoreRef.current = false;
    setResultIds([]);
    setHasMore(false);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const sequence = ++requestSequence.current;
    loadingRef.current = true;
    setLoading(true);
    searchTimer.current = setTimeout(() => {
      const requestSelectedIds = selectedKey ? selectedKey.split(",") : [];
      void runCandidateRequest(query, 0, false, true, sequence, requestSelectedIds);
    }, 220);
  }

  function onLoadMore() {
    if (loadingRef.current || !hasMoreRef.current) return;
    const sequence = ++requestSequence.current;
    loadingRef.current = true;
    setLoading(true);
    void runCandidateRequest(
      currentQuery.current,
      nextOffset.current,
      true,
      true,
      sequence,
      selectedKey ? selectedKey.split(",") : [],
    );
  }

  useEffect(() => {
    if (!selectedKey
      || resolvedSelectionKeys.current.has(selectedKey)
      || pendingSelectionKeys.current.has(selectedKey)) return;
    const requestSelectedIds = selectedKey.split(",");
    const selectedProductsReady = requestSelectedIds.every((id) => candidatesById.has(id));
    if (selectedProductsReady) return;
    const sequence = ++requestSequence.current;
    loadingRef.current = true;
    pendingSelectionKeys.current.add(selectedKey);
    void runCandidateRequest("", 0, false, false, sequence, requestSelectedIds).then((loaded) => {
      pendingSelectionKeys.current.delete(selectedKey);
      if (loaded) resolvedSelectionKeys.current.add(selectedKey);
    });
  }, [candidatesById, runCandidateRequest, selectedKey]);

  useEffect(() => () => {
    requestSequence.current += 1;
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  const calculatedCostPrice = items.reduce((total, item) => {
    const product = candidatesById.get(item.productId);
    return (
      total + Number(product?.costPrice ?? 0) * Number(item.quantity || 0)
    );
  }, 0);
  const options = resultIds.flatMap((id) => {
    const product = candidatesById.get(id);
    if (!product?.isActive || selectedIdsSet.has(product.id)) return [];
    return [{
      value: product.id,
      label: product.name,
      hint: `${product.sku ?? "—"} · ${product.baseUnit}`,
      description: `${t("products.combo.costPrice")}: ${formatCurrency(Number(product.costPrice))} · ${t("products.combo.salePrice")}: ${formatCurrency(Number(product.retailPrice))} · ${t("products.combo.stock")}: ${
        product.productKind === "service"
          ? t("products.stock.notTracked")
          : `${formatNumber(Number(product.totalStock))} ${product.baseUnit}`
      }`,
    }];
  });
  const selectedProductsReady = items.every((item) => candidatesById.has(item.productId));

  useEffect(() => {
    if (!selectedProductsReady) return;
    if (Math.abs(currentCostPrice - calculatedCostPrice) < 0.0001) return;
    setValue("costPrice", calculatedCostPrice, {
      shouldDirty: true,
      shouldValidate: true,
    });
  }, [calculatedCostPrice, currentCostPrice, selectedProductsReady, setValue]);

  function addItem(productId: string) {
    if (!productId || selectedIdsSet.has(productId)) return;
    setValue(
      "comboItems",
      [...items, { productId, quantity: 1 }],
      { shouldDirty: true, shouldValidate: true },
    );
  }

  return (
    <Section
      titleTx="products.combo.sectionTitle"
      descriptionTx="products.combo.sectionDesc"
      collapsible={false}
    >
      <Combobox
        value=""
        onChange={addItem}
        options={options}
        onSearchChange={onSearchChange}
        loading={loading}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        placeholder={t("products.combo.selectProduct")}
        showSearch
        allowClear={false}
      />

      {items.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-border bg-surface-2 px-4 py-6 text-center text-sm text-slate-500">
          {t("products.combo.empty")}
        </div>
      ) : (
        <div className="mt-3 divide-y divide-border-soft overflow-hidden rounded-xl border border-border">
          {items.map((item, index) => {
            const product = candidatesById.get(item.productId);
            return (
              <div
                key={item.productId}
                className="flex flex-wrap items-center gap-3 bg-surface px-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">
                    {product?.name ?? item.productId}
                  </div>
                  <div className="text-xs text-slate-500">
                    {product?.sku} · {product?.baseUnit}
                  </div>
                  {product && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span>
                        <span className="text-slate-500">
                          {t("products.combo.costPrice")}:
                        </span>{" "}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {formatCurrency(Number(product.costPrice))}
                        </span>
                      </span>
                      <span>
                        <span className="text-slate-500">
                          {t("products.combo.salePrice")}:
                        </span>{" "}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {formatCurrency(Number(product.retailPrice))}
                        </span>
                      </span>
                      <span>
                        <span className="text-slate-500">
                          {t("products.combo.stock")}:
                        </span>{" "}
                        <span
                          className={cn(
                            "font-semibold",
                            product.productKind === "service"
                              ? "text-slate-400"
                              : "text-slate-700 dark:text-slate-200",
                          )}
                        >
                          {product.productKind === "service"
                            ? t("products.stock.notTracked")
                            : `${formatNumber(Number(product.totalStock))} ${product.baseUnit}`}
                        </span>
                      </span>
                      {!product.isActive && (
                        <span className="font-medium text-amber-600">
                          {t("products.list.inactive")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500">
                    {t("products.combo.quantity")}
                  </span>
                  <QuantityInput
                    value={item.quantity}
                    min={0}
                    decimals={4}
                    onChange={(quantity) => {
                      setValue(
                        `comboItems.${index}.quantity`,
                        quantity,
                        { shouldDirty: true, shouldValidate: true },
                      );
                    }}
                    className="w-[132px] lg:w-32"
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="iconSm"
                  onClick={() =>
                    setValue(
                      "comboItems",
                      items.filter((_, itemIndex) => itemIndex !== index),
                      { shouldDirty: true, shouldValidate: true },
                    )
                  }
                  aria-label={t("common.delete")}
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
      {formState.errors.comboItems?.message && (
        <p className="mt-2 text-xs text-red-600">
          {t(formState.errors.comboItems.message)}
        </p>
      )}
    </Section>
  );
}

function DescriptionTab() {
  const { register, watch } = useFormCtx();
  const groupEditing = Boolean(watch("variantGroupId"));
  const groupAdding = groupEditing && watch("variantOperation") === "add";
  const groupManaging = groupEditing && !groupAdding;
  return (
    <div className="space-y-4">
      <Section title="Mô tả và thông số kỹ thuật" description="Thông số như băng tần, nguồn cấp, MIMO và hướng dẫn cài đặt được ghi ở đây; không tạo thêm SKU." collapsible={false}>
        {groupManaging
          ? <div className="space-y-3"><p className="text-sm text-slate-500">Mô tả chung được giữ nguyên khi sửa cấu trúc nhóm.</p><p className="whitespace-pre-wrap text-sm">{watch("description") || "Chưa có mô tả."}</p></div>
          : <Textarea {...register("description")} aria-label="Mô tả và thông số kỹ thuật" rows={8} />}
      </Section>
      {!groupManaging && <Section titleTx="products.description.invoiceNote" collapsible={false}>
        <Textarea {...register("invoiceNote")} aria-label="Mẫu ghi chú hóa đơn, đặt hàng" rows={4} />
      </Section>}
    </div>
  );
}

/** "Nhóm hàng" block of the iOS variants screen. */
function VariantGroupSummary({ name, skuCount }: { name: string; skuCount: number }) {
  const t = useTranslations();
  return (
    <section>
      <h2 className="text-base font-semibold">{t("mobile.products.variantsGroup")}</h2>
      <dl className="divide-y divide-border text-[15px]">
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="text-slate-500">{t("mobile.products.variantsRoot")}</dt>
          <dd className="min-w-0 text-right font-medium">{name}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="text-slate-500">{t("mobile.products.variantsSkuCount")}</dt>
          <dd className="font-medium tabular-nums">{skuCount}</dd>
        </div>
      </dl>
    </section>
  );
}

function VariantsTab({
  isEdit,
  isVariantChild,
  siblingCount,
  groupEditing,
  groupId,
  variantsOnly = false,
}: {
  groupEditing: boolean;
  groupId?: string;
  isEdit: boolean;
  isVariantChild: boolean;
  siblingCount: number;
  variantsOnly?: boolean;
}) {
  const t = useTranslations();
  const { watch } = useFormCtx();
  const groupAdding = groupEditing && watch("variantOperation") === "add";
  return (
    <div className="space-y-4">
      {!variantsOnly && <Section
        {...(groupEditing
          ? {
              title: "Đơn vị mặc định cho SKU mới",
              description: "Chỉ áp dụng cho SKU mới tạo trong nhóm. Đơn vị của SKU đã có được giữ nguyên và hiển thị khóa trong bảng bên dưới.",
            }
          : {
              titleTx: "products.sections.units",
              descriptionTx: "products.sections.unitsDesc",
            })}
        collapsible={false}
      >
        <MultiUnitField />
      </Section>}
      {variantsOnly && <section className="border-t border-border pt-5">
        <h2 className="mb-3 text-base font-semibold">{t("mobile.products.variantAttributes")}</h2>
        <AttributesField layout="ios" />
      </section>}
      {!variantsOnly && <Section
        title="Thuộc tính tạo biến thể"
        description={groupAdding ? "Cấu trúc thuộc tính của nhóm đã được khóa. Chỉ nhập giá trị thuộc tính của hàng hóa mới." : "Chọn đặc điểm phân biệt hàng bán như phiên bản, màu, dung tích. Mỗi tổ hợp tương ứng một SKU."}
        collapsible={false}
      >
        {groupAdding ? <VariantAddFields /> : <AttributesField
          locked={isEdit && !groupEditing}
          allowValueEdits={isEdit && !groupEditing && Boolean(groupId)}
        />}
        {isEdit && !groupEditing && (
          <div className="mt-3 rounded-lg border border-primary-100 bg-primary-50/60 px-3 py-2.5 text-sm text-slate-600 dark:border-primary-900/50 dark:bg-primary-950/20 dark:text-slate-300">
            {groupId ? (
              <>
                {t("products.variants.lockedSkuHint")}{" "}
                <a className="font-medium text-primary-600 underline dark:text-primary-300" href={Routes.productGroupEdit(groupId)}>
                  {t("products.variants.editGroup")}
                </a>
              </>
            ) : t("products.variants.lockedStandaloneHint")}
          </div>
        )}
      </Section>}
      {isEdit && isVariantChild && !groupEditing && (
        <SiblingApplySection siblingCount={siblingCount} />
      )}
    </div>
  );
}

function VariantAddFields() {
  const { register, watch } = useFormCtx();
  const attributes = watch("attributes") ?? [];

  return (
    <div className="space-y-3">
      {attributes.map((attribute) => {
        const fieldLabel = variantAddFieldLabel(attribute.name);
        return (
        <div
          key={attribute.attributeId}
          className="grid grid-cols-1 items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)]"
        >
          <div>
            <p className="text-sm font-semibold">{attribute.name}</p>
            <p className="text-xs text-slate-500">Thuộc tính cố định</p>
          </div>
          <Field label={fieldLabel} required>
            <Input
              {...register(`variantAddValues.${attribute.attributeId}`)}
              placeholder={`Nhập ${fieldLabel.toLocaleLowerCase("vi")}`}
              autoComplete="off"
              onFocus={(event) => {
                if (!window.matchMedia("(max-width: 767px)").matches) return;
                const input = event.currentTarget;
                window.setTimeout(() => {
                  if (document.activeElement !== input || !input.isConnected) return;
                  input.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
                }, 300);
              }}
            />
          </Field>
        </div>
        );
      })}
      {attributes.length === 0 && (
        <p className="text-sm text-red-600">Nhóm hàng chưa có thuộc tính để tạo hàng hóa cùng loại.</p>
      )}
    </div>
  );
}

const APPLY_FIELD_OPTIONS = [
  "name",
  "imageUrls",
  "category",
  "brand",
  "pricing",
  "units",
  "directSale",
] as const;

function SiblingApplySection({ siblingCount }: { siblingCount: number }) {
  const t = useTranslations();
  const { register, watch } = useFormCtx();
  const enabled = Boolean(watch("applyToSiblings.enabled"));

  return (
    <Section title={t("products.variants.applyTitle")} collapsible={false}>
      <div className="space-y-3">
        <label className="flex items-start gap-3 rounded-xl border border-border bg-surface px-4 py-3 min-h-11 min-w-11">
          <Checkbox
            {...register("applyToSiblings.enabled")}
            className="mt-1"
          />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {t("products.variants.applyToSiblings", { count: siblingCount })}
              <Info className="h-4 w-4 text-slate-400" />
            </span>
            <span className="mt-1 block text-xs text-slate-500">
              {t("products.variants.applyHint")}
            </span>
          </span>
        </label>

        {enabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 rounded-xl border border-dashed border-border bg-slate-50 p-3 dark:bg-slate-900/40">
            {APPLY_FIELD_OPTIONS.map((opt) => (
              <label
                key={opt}
                className="flex min-h-11 min-w-11 items-center gap-2 rounded-lg bg-surface px-3 py-2 text-sm lg:min-h-0 lg:min-w-0"
              >
                <Checkbox
                  value={opt}
                  {...register("applyToSiblings.fields")}
                />
                <span>{t(`products.variants.applyFields.${opt}`)}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

function BasicInfoSection({
  categories,
  brands,
  groupEditing,
}: Pick<NewProductFormProps, "categories" | "brands"> & { groupEditing: boolean }) {
  const t = useTranslations();
  const { register, watch, setValue } = useFormCtx();
  const categoryRequired = watch("productKind") !== "service";
  const [extraCats, setExtraCats] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [extraBrands, setExtraBrands] = useState<
    { id: string; name: string }[]
  >([]);

  return (
    <div className="space-y-4 px-1 sm:px-4">
      {!groupEditing && <div className="grid grid-cols-1 gap-4 max-lg:grid-cols-2 max-lg:gap-3 sm:grid-cols-2">
        <Field labelTx="products.fields.sku">
          <Input
            {...register("sku")}
            {...codeFieldKeyboardProps}
            placeholderTx="products.fields.skuPlaceholder"
          />
        </Field>
        <Field labelTx="products.fields.barcode">
          <Input
            {...register("barcode")}
            {...codeFieldKeyboardProps}
            placeholderTx="products.fields.barcodePlaceholder"
          />
        </Field>
      </div>}

      <FormField name="name" labelTx="products.fields.name" required>
        {(field) => (
          <Input
            {...field}
            placeholderTx="products.fields.namePlaceholder"
          />
        )}
      </FormField>

      <div className="grid grid-cols-1 gap-4 max-lg:grid-cols-2 max-lg:gap-3 sm:grid-cols-2">
        <FormField
          name="categoryId"
          labelTx="products.fields.category"
          required={categoryRequired}
        >
          {(field) => (
            <Combobox
              value={field.value ?? ""}
              onChange={field.onChange}
              allowClear={!categoryRequired}
              placeholder={t("products.fields.categoryPlaceholder")}
              options={[...categories, ...extraCats].map((c) => ({
                value: c.id,
                label: c.name,
              }))}
              onCreate={async (name) => {
                const r = await settleAction(createCategory(name));
                if (r.ok) {
                  setExtraCats((x) => [...x, r.data]);
                  return r.data.id;
                }
                return null;
              }}
            />
          )}
        </FormField>
        <Field labelTx="products.fields.brand">
          <Combobox
            value={watch("brandId") ?? ""}
            onChange={(v) => setValue("brandId", v)}
            placeholder={t("products.fields.brandPlaceholder")}
            options={[...brands, ...extraBrands].map((b) => ({
              value: b.id,
              label: b.name,
            }))}
            onCreate={async (name) => {
              const r = await settleAction(createBrand(name));
              if (r.ok) {
                setExtraBrands((x) => [...x, r.data]);
                return r.data.id;
              }
              return null;
            }}
          />
        </Field>
      </div>
      {groupEditing && <p className="text-sm text-slate-500">SKU, mã vạch, giá và tồn kho được chỉnh trên từng dòng ở tab Đơn vị &amp; thuộc tính.</p>}
    </div>
  );
}

function ImageUploadGrid({
  storeId,
  publicMediaBaseUrl,
  initialManagedImages,
  imageUrlDraft,
  imageUrlDraftError,
  onImageUrlDraftChange,
}: {
  storeId: string;
  publicMediaBaseUrl: string;
  initialManagedImages: UploadedProductImage[];
  imageUrlDraft: string;
  imageUrlDraftError: "invalid" | "limit" | null;
  onImageUrlDraftChange: (value: string) => void;
}) {
  const t = useTranslations();
  const { watch, setValue } = useFormCtx();
  const urls: string[] = watch("imageUrls") ?? [];
  const urlInput = imageUrlDraft;
  const initialMediaIds = useMemo(
    () => new Set(initialManagedImages.map((image) => image.mediaId)),
    [initialManagedImages],
  );
  const [managedImages, setManagedImages] = useState(initialManagedImages);
  const [drafts, setDrafts] = useState<ProductImageUploadDraft[]>([]);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [showAllImages, setShowAllImages] = useState(false);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryId = useId();
  const previewUrl = selectedUrl && urls.includes(selectedUrl) ? selectedUrl : urls[0];
  const previewIndex = urls.indexOf(previewUrl);
  const visibleUrls = showAllImages ? urls : urls.slice(0, 4);

  function setImageState(
    nextUrls: string[],
    nextManagedImages: UploadedProductImage[],
  ) {
    const managedByUrl = new Map(
      nextManagedImages.map((image) => [image.url, image]),
    );
    const orderedManaged = nextUrls.flatMap((url) => {
      const image = managedByUrl.get(url);
      return image ? [image] : [];
    });
    setManagedImages(orderedManaged);
    setValue("imageUrls", nextUrls, { shouldDirty: true });
    setValue(
      "imageMediaIds",
      orderedManaged.map((image) => image.mediaId),
      { shouldDirty: true },
    );
  }

  function addImageUrl() {
    if (uploading || urls.length >= MAX_IMAGES) return;
    const value = urlInput.trim();
    setErr("");
    try {
      const parsed = new URL(value);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      if (urls.includes(value)) {
        onImageUrlDraftChange("");
        return;
      }
      setImageState([...urls, value], managedImages);
      setSelectedUrl(value);
      onImageUrlDraftChange("");
      setShowUrlInput(false);
    } catch {
      setErr(t("products.fields.imageUrlInvalid"));
    }
  }

  async function uploadFiles(nextDrafts: ProductImageUploadDraft[]) {
    if (nextDrafts.length === 0) return;
    setErr("");
    setUploading(true);
    const result = await uploadProductImageFiles({
      completed: [],
      drafts: nextDrafts,
      targetId: storeId,
      publicMediaBaseUrl,
    });
    if (result.completed.length > 0) {
      setImageState(
        [...urls, ...result.completed.map((image) => image.url)],
        [...managedImages, ...result.completed],
      );
    }
    setDrafts(result.remaining);
    if (result.error) setErr(t("products.fields.imageUploadError"));
    setUploading(false);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const available = MAX_IMAGES - urls.length;
    const nextDrafts = [
      ...drafts,
      ...Array.from(files, (file) => ({ file })),
    ].slice(0, available);
    setDrafts(nextDrafts);
    await uploadFiles(nextDrafts);
  }

  const remove = async (url: string) => {
    const image = managedImageToDeleteImmediately({
      url,
      managedImages,
      initialMediaIds,
    });
    setImageState(
      urls.filter((candidate) => candidate !== url),
      managedImages.filter((candidate) => candidate.url !== url),
    );
    if (image) {
      try {
        await deleteUploadedProductImage(image);
      } catch {
        setErr(t("products.fields.imageUploadError"));
      }
    }
  };

  return (
    <div className="mx-auto w-full max-w-sm space-y-3 lg:max-w-none" aria-busy={uploading}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("products.fields.image")}</h2>
        <span className="text-xs tabular-nums text-slate-500">{urls.length}/{MAX_IMAGES}</span>
      </div>
      {previewUrl ? (
        <div className="relative mx-auto h-[200px] w-full max-w-[220px] overflow-hidden rounded-xl border border-border bg-white">
          <Image
            src={previewUrl}
            alt={t("products.fields.imagePreview", { index: previewIndex + 1 })}
            fill
            sizes="220px"
            className="object-contain p-3"
            unoptimized
          />
          {previewIndex === 0 && (
            <span className="absolute left-2 top-2 rounded bg-primary-600 px-2 py-1 text-xs font-medium text-white">
              {t("products.fields.primaryImage")}
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="iconSm"
            disabled={uploading}
            onClick={() => void remove(previewUrl)}
            className="absolute right-2 top-2 h-11 w-11 bg-surface lg:h-9 lg:w-9"
            aria-label={t("products.fields.removeImage", { index: previewIndex + 1 })}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="flex h-[160px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface-2 text-slate-500">
          <ImagePlus className="h-7 w-7" />
          <span className="text-sm">{t("products.fields.noImages")}</span>
        </div>
      )}
      {urls.length > 1 && (
        <div id={`${galleryId}-thumbnails`} className="grid grid-cols-4 gap-2">
          {visibleUrls.map((url, index) => (
            <button
              key={url}
              type="button"
              onClick={() => setSelectedUrl(url)}
              aria-label={t("products.fields.imagePreview", { index: index + 1 })}
              aria-pressed={url === previewUrl}
              className={cn(
                "relative aspect-square min-h-11 overflow-hidden rounded-lg border bg-white transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600",
                url === previewUrl ? "border-primary-600 ring-1 ring-primary-600" : "border-border hover:border-primary-400",
              )}
            >
              <Image src={url} alt="" fill sizes="64px" className="object-contain p-1" unoptimized />
            </button>
          ))}
        </div>
      )}
      {urls.length > 4 && (
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          aria-expanded={showAllImages}
          aria-controls={`${galleryId}-thumbnails`}
          onClick={() => setShowAllImages((value) => !value)}
        >
          {showAllImages ? t("products.fields.collapseImages") : t("products.fields.showAllImages", { count: urls.length })}
        </Button>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept={PRODUCT_IMAGE_ACCEPT}
        multiple
        disabled={uploading || urls.length >= MAX_IMAGES}
        onChange={(event) => {
          void upload(event.target.files);
          event.target.value = "";
        }}
        className="hidden"
      />
      {urls.length < MAX_IMAGES && (
        <>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            loading={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {!uploading && <ImagePlus className="h-4 w-4" />}
            {t("products.fields.addImage")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            disabled={uploading}
            aria-expanded={showUrlInput || Boolean(imageUrlDraft)}
            aria-controls={`${galleryId}-url`}
            onClick={() => setShowUrlInput((value) => !value)}
          >
            <Link2 className="h-4 w-4" />
            {t("products.fields.addFromUrl")}
          </Button>
          {(showUrlInput || Boolean(imageUrlDraft) || Boolean(imageUrlDraftError)) && (
            <div id={`${galleryId}-url`} className="space-y-2">
              <Input
                type="url"
                autoFocus
                value={urlInput}
                disabled={uploading}
                onChange={(event) => {
                  onImageUrlDraftChange(event.target.value);
                  setErr("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addImageUrl();
                  }
                }}
                placeholder={t("products.fields.imageUrlPlaceholder")}
                aria-label={t("products.fields.imageUrl")}
                aria-invalid={Boolean(err || imageUrlDraftError)}
                aria-describedby={err || imageUrlDraftError ? `${galleryId}-error` : undefined}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={addImageUrl}
                disabled={uploading || !urlInput.trim()}
                tx="products.fields.addImageUrl"
                className="w-full"
              />
            </div>
          )}
        </>
      )}
      {drafts.length > 0 && !uploading && (
        <Button type="button" variant="secondary" onClick={() => void uploadFiles(drafts)} className="w-full">
          {t("common.retry")}
        </Button>
      )}
      {err || imageUrlDraftError ? (
        <p id={`${galleryId}-error`} role="alert" className="text-xs text-red-600">
          {err ?? (imageUrlDraftError === "limit"
            ? t("products.fields.imageLimitReached")
            : t("products.fields.imageUrlInvalid"))}
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-slate-500">{t("products.fields.imageHint")}</p>
      )}
    </div>
  );
}

function PricingFields({ priceBooks }: { priceBooks: PriceBookRow[] }) {
  const t = useTranslations();
  const { setValue, watch } = useFormCtx();
  const isCombo = watch("productKind") === "combo";
  const baseUnit = watch("baseUnit") || "cái";
  const units = (watch("units") ?? []).filter((unit) => !(unit.unitName === baseUnit && unit.multiplier === 1));
  const retailPrice = watch("retailPrice") ?? 0;
  const priceBookPrices = watch("priceBookPrices") ?? {};
  const [open, setOpen] = useState(false);
  const [draftOverrides, setDraftOverrides] =
    useState<Record<string, number | null>>(priceBookPrices);
  const priceBooksDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open, onEscape: () => setOpen(false), elementRef: priceBooksDialogRef });

  function openPriceBooks() {
    setDraftOverrides({ ...(watch("priceBookPrices") ?? {}) });
    setOpen(true);
  }

  function applyPriceBooks() {
    setValue("priceBookPrices", draftOverrides, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setOpen(false);
  }

  const activeBooks = priceBooks.filter((book) => !book.isDefault && !isPriceBookReadOnly(book));

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-4 max-lg:grid-cols-2 max-lg:gap-3.5 md:grid-cols-[1fr_1fr_auto] lg:grid-cols-[1fr_1fr_auto]">
        <Field
          labelTx="products.pricing.costPrice"
          hintTx={isCombo ? "products.combo.costAutoHint" : undefined}
        >
          <MoneyInput
            value={watch("costPrice")}
            onChange={(v) => setValue("costPrice", v ?? 0)}
            suffix={`đ/${baseUnit}`}
            decimals={2}
            aria-label={`Giá vốn mỗi ${baseUnit}`}
            min={0}
            readOnly={isCombo}
            className={cn(isCombo && "bg-surface-2 text-slate-600")}
          />
        </Field>
        <Field labelTx="products.pricing.retailPrice">
          <MoneyInput
            value={watch("retailPrice")}
            onChange={(v) => setValue("retailPrice", v ?? 0)}
            suffix={`đ/${baseUnit}`}
            decimals={2}
            aria-label={`Giá bán mỗi ${baseUnit}`}
            min={0}
          />
        </Field>
        <button
          type="button"
          onClick={openPriceBooks}
          disabled={activeBooks.length === 0}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary-600 hover:bg-primary-50 md:mt-[30px] dark:hover:bg-primary-950/30 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0 max-lg:col-span-2 max-lg:min-h-12 max-lg:justify-start max-lg:rounded-[8px] max-lg:border max-lg:border-border max-lg:px-3 max-lg:text-[15px]"
        >
          <Tag className="h-4 w-4 max-lg:size-[18px] max-lg:text-ios-label-secondary" />
          <span className="max-lg:min-w-0 max-lg:flex-1 max-lg:text-left">{t("products.pricing.setupPriceBooks")}</span>
          <ChevronRight className="size-4 text-ios-label lg:hidden" aria-hidden="true" />
        </button>
      </div>

      {units.length > 0 && <div className="mt-3 border-t border-border-soft pt-3 text-sm" aria-label="Giá bán theo đơn vị">
        <p className="mb-2 font-medium">Giá bán theo đơn vị</p>
        <ul className="space-y-2">{units.map((unit, index) => <li key={unit.id ?? index} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-slate-500">1 {unit.unitName || "đơn vị"} = {new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(unit.multiplier)} {baseUnit}</span>
          <span><span className="font-semibold tabular-nums">{new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(unit.priceOverride ?? Math.round(retailPrice * unit.multiplier))} đ/{unit.unitName || "đơn vị"}</span>
            <span className="ml-2 text-xs text-slate-500">{unit.priceOverride == null ? "Quy đổi" : "Giá riêng"}</span></span>
        </li>)}</ul>
        <p className="mt-2 text-xs text-slate-500">Sửa giá riêng tại Đơn vị &amp; thuộc tính. Thay đổi giá sẽ được xác nhận trước khi lưu.</p>
      </div>}

      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-0 sm:p-6">
          <div
            ref={priceBooksDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-price-books-title"
            className="flex h-dvh w-full max-w-5xl flex-col overflow-hidden bg-surface shadow-2xl sm:h-auto sm:max-h-[88dvh] sm:rounded-2xl"
          >
            <header className="flex items-start justify-between gap-3 px-5 py-4 sm:px-6">
              <div>
                <h3
                  id="product-price-books-title"
                  className="text-xl font-bold text-slate-900 dark:text-slate-100"
                >
                  {t("products.pricing.choosePriceBooks")}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {t("products.pricing.activeBookCount", {
                    count: activeBooks.length,
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid h-11 w-11 place-items-center rounded-lg text-slate-500 hover:bg-surface-2 lg:h-9 lg:w-9"
                aria-label={t("common.close")}
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-auto overscroll-contain px-5 pb-4 sm:px-6" data-mobile-audit="product-price-books">
              <table className="block w-full min-w-0 text-sm lg:table lg:min-w-[640px]">
                <thead className="hidden lg:table-header-group">
                  <tr className="bg-canvas text-left text-xs uppercase text-slate-500">
                    <th className="px-4 py-3 font-semibold">
                      {t("pricing.cols.name")}
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      {t("products.pricing.retailPrice")}
                    </th>
                    <th className="w-12 px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="block divide-y divide-border-soft lg:table-row-group">
                  {activeBooks.map((book) => {
                    const value = draftOverrides[book.id] ?? null;
                    return (
                      <tr key={book.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-3 lg:table-row lg:py-0">
                        <td className="col-span-2 block p-0 break-words font-medium lg:table-cell lg:px-4 lg:py-3">{book.name}</td>
                        <td className="block p-0 lg:table-cell lg:px-4 lg:py-3">
                          <div className="mb-1 text-xs font-semibold text-slate-500 lg:hidden">{t("products.pricing.retailPrice")}</div>
                          <MoneyInput
                            value={value}
                            onChange={(next) => {
                              setDraftOverrides((current) => ({
                                  ...current,
                                  [book.id]: next,
                                }));
                            }}
                            suffix={`đ/${baseUnit}`}
                            decimals={2}
                            aria-label={`${book.name} mỗi ${baseUnit}`}
                            min={0}
                            className="min-h-11 w-full lg:ml-auto lg:block lg:max-w-[260px] lg:min-h-0"
                          />
                        </td>
                        <td className="block p-0 text-right lg:table-cell lg:px-4 lg:py-3">
                          {!book.isDefault && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftOverrides((current) => ({
                                  ...current,
                                  [book.id]: null,
                                }))
                              }
                              className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-surface-2 hover:text-er lg:h-9 lg:w-9"
                              aria-label={t("common.clear")}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <footer className="grid grid-cols-2 gap-2 border-t border-border px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex sm:justify-end sm:px-6 sm:pb-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                tx="common.cancel"
                className="w-full sm:w-auto"
              />
              <Button
                type="button"
                onClick={applyPriceBooks}
                tx="common.done"
                className="w-full sm:w-auto"
              />
            </footer>
          </div>
        </div>
      )}
    </>
  );
}

function StockFields() {
  const { setValue, watch } = useFormCtx();
  const currentStock = watch("currentStock");
  const editingStock = currentStock !== undefined;
  const groupEditing = Boolean(watch("variantGroupId"));
  const groupAdding = groupEditing && watch("variantOperation") === "add";
  const hasVariants = (groupEditing && !groupAdding) || (!groupAdding && !editingStock && (watch("attributes") ?? []).some((attribute) => attribute.createsVariants !== false));
  if (hasVariants) return <p className="text-sm text-slate-500">Tồn được quản lý trên từng SKU trong tab Đơn vị & thuộc tính. Nhóm không có tồn riêng.</p>;
  return (
    // No maximum level: nothing stores it, so the field is not offered.
    <div className="grid grid-cols-1 max-lg:grid-cols-2 max-lg:items-end max-lg:gap-2.5 md:grid-cols-2 gap-4">
      <Field labelTx="products.stock.current">
        <NumberInput
          value={editingStock ? currentStock : watch("initialStock")}
          onChange={(v) => setValue(editingStock ? "currentStock" : "initialStock", v ?? 0)}
          min={editingStock ? MIN_STOCK_QUANTITY : 0}
          decimals={4}
        />
      </Field>
      <Field labelTx="products.stock.min">
        <NumberInput
          decimals={4}
          value={watch("minLevel")}
          onChange={(v) => setValue("minLevel", v ?? 0)}
          min={0}
        />
      </Field>
    </div>
  );
}

function PhysicalFields() {
  const t = useTranslations();
  const { register, setValue, watch } = useFormCtx();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field labelTx="products.physical.location">
          <Input
            {...register("location")}
            placeholderTx="products.physical.locationPlaceholder"
          />
        </Field>
        <Field labelTx="products.physical.weight">
          <div className="flex gap-2">
            <NumberInput
              value={watch("weight") ?? null}
              onChange={(v) => setValue("weight", v)}
              min={0}
              decimals={3}
              className="flex-1"
            />
            <Select
              {...register("weightUnit")}
              className="w-20"
              options={[
                { value: "g", label: "g" },
                { value: "kg", label: "kg" },
              ]}
            />
          </div>
        </Field>
      </div>

      <Field labelTx="products.physical.dimensions">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <NumberInput
            value={watch("width") ?? null}
            onChange={(v) => setValue("width", v)}
            placeholder={t("products.physical.width")}
            min={0}
          />
          <NumberInput
            value={watch("length") ?? null}
            onChange={(v) => setValue("length", v)}
            placeholder={t("products.physical.length")}
            min={0}
          />
          <NumberInput
            value={watch("thickness") ?? null}
            onChange={(v) => setValue("thickness", v)}
            placeholder={t("products.physical.thickness")}
            min={0}
          />
          <Select
            {...register("dimUnit")}
            options={[
              { value: "mm", label: "mm" },
              { value: "cm", label: "cm" },
              { value: "m", label: "m" },
            ]}
          />
        </div>
      </Field>
    </div>
  );
}
