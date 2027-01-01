"use client";

import { MobileFormHeader, mobileFormSectionTitle } from "@/components/mobile-form-header";
import { settleAction } from "@/lib/settle-action";
import { codeFieldKeyboardProps, phoneFieldKeyboardProps } from "@/lib/mobile-keyboard";
import { cn } from "@/lib/utils";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { useTranslations } from "next-intl";
import { Pencil, Loader2, X } from "lucide-react";
import { updateCustomer } from "@/lib/actions/partners";
import { VietnamAddressFields } from "@/components/addresses/vietnam-address-fields";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type CustomerType = "retail" | "wholesale" | "contractor" | "agent";

export function CustomerEdit({ customer, open: controlledOpen, onOpenChange, hideTrigger = false }: {
  /** Controlled mode for the phone detail "…" menu. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  customer: {
    id: string; name: string; phone: string | null; email: string | null;
    zaloUserId: string | null;
    address: string | null; addressLine?: string; addressProvinceCode?: string; addressWardCode?: string;
    type: CustomerType; taxCode: string | null;
    debtLimit: string | null; note: string | null;
  };
}) {
  const t = useTranslations();
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const editDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open, onEscape: () => setOpen(false), elementRef: editDialogRef });
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [zaloUserId, setZaloUserId] = useState(customer.zaloUserId ?? "");
  const [email, setEmail] = useState(customer.email ?? "");
  const address = customer.address ?? "";
  const [addressLine, setAddressLine] = useState(customer.addressLine || customer.address || "");
  const [addressProvinceCode, setAddressProvinceCode] = useState(customer.addressProvinceCode ?? "");
  const [addressWardCode, setAddressWardCode] = useState(customer.addressWardCode ?? "");
  const [type, setType] = useState<CustomerType>(customer.type);
  const [taxCode, setTaxCode] = useState(customer.taxCode ?? "");
  const [debtLimit, setDebtLimit] = useState(String(Number(customer.debtLimit ?? 0)));
  const [note, setNote] = useState(customer.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true); setError("");
    const res = await settleAction(updateCustomer({
      id: customer.id, name: name.trim(), phone, zaloUserId, email, address,
      addressLine, addressProvinceCode, addressWardCode, type,
      taxCode, debtLimit: Number(debtLimit) || 0, note,
    }));
    setSaving(false);
    if (res.ok) { setOpen(false); router.refresh(); }
    else setError(t(res.error));
  }

  const input = "min-h-11 w-full px-3 py-2 text-sm rounded-lg border border-border bg-surface";
  const lbl = "text-xs font-medium text-slate-500 mb-1 block";

  return (
    <>
      {!hideTrigger && (
        <button onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 px-4 rounded-lg border border-border text-sm font-medium hover:bg-surface-2 min-w-11">
          <Pencil className="w-4 h-4" />{t("common.edit")}
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[130] grid place-items-center bg-black/40 p-4 max-lg:block max-lg:bg-canvas max-lg:p-0" onClick={() => setOpen(false)}>
          <div ref={editDialogRef} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-surface rounded-2xl shadow-xl p-5 max-h-[90vh] overflow-auto max-lg:h-dvh max-lg:max-h-none max-lg:max-w-none max-lg:rounded-none max-lg:bg-canvas max-lg:p-0 max-lg:pb-[max(1.5rem,env(safe-area-inset-bottom))] max-lg:shadow-none">
            {/* Phones: NativeCustomerEditorView presented full screen. */}
            <MobileFormHeader
              title={t("mobile.customers.editor.editTitle")}
              onCancel={() => setOpen(false)}
              submitLabel={t("mobile.customers.editor.save")}
              onSubmit={() => void save()}
              submitting={saving}
            />
            <div className="flex items-center justify-between mb-4 max-lg:hidden">
              <h2 className="font-bold">{t("customers.editTitle")}</h2>
              <button onClick={() => setOpen(false)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            {error && <div className="mb-3 max-lg:mx-ios-inset max-lg:mt-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 text-sm text-red-700 dark:text-red-400">{error}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-lg:flex max-lg:flex-col max-lg:px-ios-inset max-lg:pt-ios-section">
              <h3 className={mobileFormSectionTitle}>{t("mobile.customers.editor.contact")}</h3>
              <h3 className={cn(mobileFormSectionTitle, "order-5 pt-2")}>{t("mobile.customers.editor.relationship")}</h3>
              <h3 className={cn(mobileFormSectionTitle, "order-8 pt-2")}>{t("mobile.customers.editor.additional")}</h3>
              <div className="sm:col-span-2"><label className={lbl}>{t("customers.fields.name")}</label><input className={input} value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div><label className={lbl}>{t("customers.cols.phone")}</label><input className={input} {...phoneFieldKeyboardProps} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
              <div><label className={lbl}>Email</label><input className={input} {...codeFieldKeyboardProps} inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div className="sm:col-span-2"><label className={lbl}>{t("customers.fields.zaloUserId")}</label><input className={`${input} font-mono`} {...codeFieldKeyboardProps} value={zaloUserId} onChange={(e) => setZaloUserId(e.target.value)} /></div>
              <VietnamAddressFields
                idPrefix="customer-edit-address"
                className="sm:col-span-2"
                value={{ addressLine, addressProvinceCode, addressWardCode }}
                onChange={(value) => {
                  setAddressLine(value.addressLine);
                  setAddressProvinceCode(value.addressProvinceCode);
                  setAddressWardCode(value.addressWardCode);
                }}
              />
              <div className="max-lg:order-6"><label className={lbl}>{t("customers.cols.type")}</label>
                <Select
                  className={input}
                  value={type}
                  onChange={(e) => setType(e.target.value as CustomerType)}
                  options={(["retail", "wholesale", "contractor", "agent"] as CustomerType[]).map((ty) => ({ value: ty, label: t(`customers.types.${ty}`) }))}
                />
              </div>
              <div className="max-lg:order-9"><label className={lbl}>{t("customers.fields.taxCode")}</label><input className={input} {...codeFieldKeyboardProps} value={taxCode} onChange={(e) => setTaxCode(e.target.value)} /></div>
              <div className="max-lg:order-7"><label className={lbl}>{t("customers.fields.debtLimit")}</label><MoneyInput className={`no-spinner text-right ${input}`} value={debtLimit} onChange={(v) => setDebtLimit(String(v ?? 0))} /></div>
              <div className="sm:col-span-2 max-lg:order-10"><label className={lbl}>{t("customers.fields.note")}</label><input className={input} value={note} onChange={(e) => setNote(e.target.value)} /></div>
            </div>
            <div className="sticky -bottom-5 z-10 flex justify-end gap-2 mt-5 -mx-5 -mb-5 px-5 py-4 border-t border-border bg-surface max-lg:hidden">
              <button onClick={() => setOpen(false)} className="min-h-11 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm min-w-11">{t("common.cancel")}</button>
              <button onClick={save} disabled={saving} className="inline-flex min-h-11 items-center gap-2 px-4 rounded-lg bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-sm font-medium min-w-11">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}{t("common.save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
