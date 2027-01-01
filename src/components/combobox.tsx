"use client";

import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Search, Check, ImageIcon, Plus, Loader2, X } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { selectAllInputOnClick } from "@/lib/input-selection";
import { normalizeSearch } from "@/lib/normalize";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { positionFloatingMenu } from "@/lib/floating-menu-position";
import { keyboardManagedListProps, searchFieldKeyboardProps } from "@/lib/mobile-keyboard";
import { useKeyboardFrame } from "@/components/use-keyboard-inset";

export interface ComboOption {
  value: string;
  label: string;
  hint?: string;
  description?: string;
  imageUrl?: string | null;
}
/** Alias ngữ nghĩa — cùng kiểu với ComboOption. */
export type SearchableOption = ComboOption;

function findScrollBoundary(element: HTMLElement | null) {
  let parent = element?.parentElement ?? null;
  while (parent) {
    const styles = window.getComputedStyle(parent);
    if (/(auto|scroll|overlay)/.test(`${styles.overflow} ${styles.overflowY}`)) return parent;
    parent = parent.parentElement;
  }
  return null;
}

/**
 * SearchableSelect — picker chọn 1 mục từ danh sách, có ô tìm kiếm.
 * - Lọc bỏ dấu, không phân biệt hoa/thường (normalizeSearch, "bao ve" khớp "Bảo vệ").
 * - showSearch: mặc định AUTO (bật khi > 8 lựa chọn). Ép on/off qua prop.
 * - Điều hướng bàn phím ↑/↓/Enter/Esc; check ở mục đang chọn.
 * - onCreate: cho phép tạo mới một mục từ ô tìm (vd nhóm hàng/thương hiệu).
 * Dùng chung mọi nơi cần chọn thực thể (KH/SP/NCC/ĐVT/bảng giá/kho…).
 */
export function SearchableSelect({
  value, onChange, options, placeholder, className, allowClear = true, onCreate, showSearch, disabled, actionLabel, onAction, actionIcon, id, ariaLabel,
  onSearchChange, loading = false, hasMore = false, onLoadMore, triggerClassName,
}: {
  value: string;
  onChange: (v: string) => void;
  options: ComboOption[];
  placeholder?: string;
  className?: string;
  allowClear?: boolean;
  onCreate?: (name: string) => Promise<string | null>;
  /** Hiện ô tìm. Mặc định auto: bật khi options.length > 8. */
  showSearch?: boolean;
  disabled?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: ReactNode;
  id?: string;
  ariaLabel?: string;
  /** Fetch a bounded remote page whenever the opened picker's query changes. */
  onSearchChange?: (query: string) => void;
  loading?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  /** Extra classes for the trigger, e.g. the borderless native POS pickers. */
  triggerClassName?: string;
}) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [active, setActive] = useState(0);
  const [isDesktop, setIsDesktop] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const onSearchChangeRef = useRef(onSearchChange);
  const selected = options.find((o) => o.value === value);
  const searchable = showSearch ?? options.length > 8;
  const remoteSearch = Boolean(onSearchChange);
  const keyboard = useKeyboardFrame();

  useLayoutEffect(() => {
    onSearchChangeRef.current = onSearchChange;
  }, [onSearchChange]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const syncViewport = () => setIsDesktop(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const nq = normalizeSearch(q);
  const filtered = useMemo(
    () => remoteSearch
      ? options
      : nq
        ? options.filter((o) => normalizeSearch(`${o.label} ${o.hint ?? ""} ${o.description ?? ""}`).includes(nq))
        : options,
    [nq, options, remoteSearch]
  );
  const exact = options.some((o) => normalizeSearch(o.label) === nq);

  useEffect(() => {
    if (open) onSearchChangeRef.current?.(q);
  }, [open, q]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- reset highlighted index when query/open changes
  useEffect(() => { setActive(0); }, [nq, open]);

  useEffect(() => {
    // Phones open the sheet with the list visible, like iOS pickers: autofocus
    // would pop the software keyboard over half the options.
    if (!open || !searchable || !isDesktop) return;
    const frame = window.requestAnimationFrame(() => {
      searchRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, searchable, isDesktop]);

  useLayoutEffect(() => {
    if (!open || !isDesktop) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- discard the desktop portal position when it closes or switches to the mobile sheet
      setMenuStyle(null);
      return;
    }

    const updateMenuPosition = () => {
      const trigger = ref.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!trigger || !menu) return;

      const boundary = findScrollBoundary(ref.current)?.getBoundingClientRect();
      const width = Math.min(trigger.width, Math.max(0, window.innerWidth - 16));
      const position = positionFloatingMenu({
        trigger,
        menu: { width, height: menu.scrollHeight },
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          top: boundary?.top,
          bottom: boundary?.bottom,
        },
        preferredSide: "bottom",
        gap: 4,
      });
      setMenuStyle({
        position: "fixed",
        left: position.left,
        top: position.top,
        width,
        maxHeight: position.maxHeight,
        visibility: "visible",
      });
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [allowClear, filtered.length, isDesktop, loading, onAction, onCreate, open, q, searchable]);

  async function create() {
    if (!onCreate || !q.trim() || creating) return;
    setCreating(true);
    const id = await onCreate(q.trim());
    setCreating(false);
    if (id) { onChange(id); setOpen(false); setQ(""); }
  }

  function pick(v: string) { onChange(v); setOpen(false); setQ(""); }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      // An open list claims Escape; a closed one lets the enclosing modal close.
      if (open) { e.preventDefault(); setOpen(false); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[active]) pick(filtered[active].value);
      else if (onCreate && q.trim() && !exact) create();
    }
  }

  const menuSurface = (
    <div
      ref={menuRef}
      data-keyboard-aware=""
      style={isDesktop
        ? (menuStyle ?? { position: "fixed", left: 0, top: 0, visibility: "hidden" })
        // Phone sheet keeps a fixed height (not sized by the result count) and
        // rides on the software keyboard so a short result list never hides under it.
        : keyboard.inset > 0
          ? { bottom: keyboard.inset, height: `min(80dvh, 640px, ${Math.max(0, keyboard.visibleHeight - 16)}px)`, paddingBottom: 0 }
          : undefined}
      className={isDesktop
        ? "z-[1000] min-w-0 rounded-xl border border-border bg-surface shadow-e2 overflow-hidden flex flex-col"
        : "fixed inset-x-0 bottom-0 z-[1000] h-[min(80dvh,640px)] rounded-t-2xl bg-surface border border-border shadow-e2 overflow-hidden flex flex-col pb-[var(--bottom-safe)] animate-[slideUp_180ms_ease]"}
    >
      {/* mobile header: tay nắm + tiêu đề + đóng */}
      <div className="lg:hidden">
        <div className="flex justify-center pt-2"><span className="h-1 w-9 rounded-full bg-border" /></div>
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border-soft">
          <Text as="span" weight="semibold" truncate text={placeholder ?? t("search")} />
          <Button type="button" variant="ghost" size="iconSm" onClick={() => setOpen(false)}>
            <X className="w-5 h-5" />
          </Button>
        </div>
      </div>
      {searchable && (
        <div className="border-b border-border-soft">
          <Input
            ref={searchRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onClick={selectAllInputOnClick}
            onKeyDown={onKeyDown}
            {...searchFieldKeyboardProps}
            placeholder={placeholder ?? t("search")}
            leftIcon={<Search />}
            className="h-11 rounded-none border-0 bg-transparent focus:ring-0 focus:border-transparent"
          />
        </div>
      )}
      <div
        ref={listRef}
        {...keyboardManagedListProps}
        className="min-h-0 flex-1 overflow-auto overscroll-contain py-1 lg:max-h-64"
        onKeyDown={onKeyDown}
        aria-busy={loading}
        onScroll={(event) => {
          const list = event.currentTarget;
          if (onLoadMore && hasMore && !loading && list.scrollHeight - list.scrollTop - list.clientHeight < 32) {
            onLoadMore();
          }
        }}
      >
        {onAction && actionLabel && (
          <Button
            type="button"
            variant="ghost"
            block
            onClick={() => { onAction(); setOpen(false); setQ(""); }}
            className="justify-start rounded-none px-3 py-3 lg:py-1.5 text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-950/40"
          >
            {actionIcon ?? <Plus className="w-4 h-4" />}
            <Text as="span" weight="medium" className="text-current" text={actionLabel} />
          </Button>
        )}
        {allowClear && (
          <Button
            type="button"
            variant="ghost"
            block
            onClick={() => { onChange(""); setOpen(false); }}
            className="justify-start rounded-none px-3 py-3 lg:py-1.5 text-slate-400"
            text={t("clear")}
          />
        )}
        {onCreate && q.trim() && !exact && (
          <Button
            type="button"
            variant="ghost"
            block
            onClick={create}
            disabled={creating}
            className="justify-start rounded-none px-3 py-3 lg:py-1.5 text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-950/40"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <Text as="span" weight="medium" className="text-current" text={`${t("add")} “${q.trim()}”`} />
          </Button>
        )}
        {filtered.length === 0 && !(onCreate && q.trim()) ? (
          loading
            ? <div role="status" className="flex justify-center px-3 py-4"><Loader2 className="h-4 w-4 animate-spin text-slate-400" /></div>
            : <Text as="div" variant="muted" className="px-3 py-3 text-center" text={t("noResults")} />
        ) : filtered.slice(0, 200).map((o, i) => (
          <Button
            key={o.value}
            type="button"
            variant="ghost"
            block
            onMouseEnter={() => setActive(i)}
            onClick={() => pick(o.value)}
            className={cn(
              "h-auto min-h-12 min-w-11 justify-between rounded-none px-3 text-left",
              o.imageUrl ? "min-h-16 py-2.5" : "min-h-12 py-2",
              i === active && "bg-surface-2",
              o.value === value && "bg-primary-50 dark:bg-primary-950/40"
            )}
          >
            <span className="flex min-w-0 flex-1 items-center gap-3">
              {o.imageUrl !== undefined && (
                <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-border-soft bg-surface-2">
                  {o.imageUrl ? (
                    <Image
                      src={o.imageUrl}
                      alt=""
                      width={44}
                      height={44}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-slate-300" />
                  )}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <Text as="span" truncate className="block min-w-0 font-medium text-current">
                  {o.label}{o.hint && <Text as="span" variant="muted" size="xs" className="ml-1 font-normal" text={o.hint} />}
                </Text>
                {o.description && (
                  <Text
                    as="span"
                    variant="muted"
                    size="xs"
                    truncate
                    className="mt-1 block"
                    text={o.description}
                  />
                )}
              </span>
            </span>
            {o.value === value && <Check className="w-4 h-4 text-primary-600 shrink-0" />}
          </Button>
        ))}
        {loading && filtered.length > 0 && (
          <div role="status" className="flex justify-center px-3 py-3">
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={ref} className={cn("relative", className)}>
      <Button
        type="button"
        id={id}
        variant="outline"
        block
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => { setOpen((v) => !v); setQ(""); }}
        className={cn("relative h-11 justify-start rounded-[10px] pl-3 pr-9 text-left lg:h-10", triggerClassName)}
      >
        <Text
          as="span"
          truncate
          variant={selected ? "default" : "muted"}
          className="text-current"
          text={selected ? selected.label : (placeholder ?? "—")}
        />
        <ChevronDown className={cn("w-4 h-4 text-slate-400 shrink-0 absolute right-2.5 transition-transform", open && "rotate-180")} />
      </Button>

      {open && (
        <>
          {!isDesktop && <div className="fixed inset-0 bg-black/40 z-[999] lg:hidden" onClick={() => setOpen(false)} />}
          {isDesktop && typeof document !== "undefined" ? createPortal(menuSurface, document.body) : menuSurface}
        </>
      )}
    </div>
  );
}

/** Alias tương thích ngược — tên cũ dùng khắp codebase. */
export const Combobox = SearchableSelect;
