"use client";

import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { dragTargetIndex } from "@/lib/pos/cart-line-order";

const MOVE_THRESHOLD = 4;
const EDGE_SIZE = 56;
const EDGE_MAX_SPEED = 14;
const SHIFT_TRANSITION = "transform 160ms cubic-bezier(0.2, 0, 0, 1)";

type Drag = {
  pointerId: number;
  handle: HTMLElement;
  list: HTMLElement;
  rows: HTMLElement[];
  /** Row boxes in the list's scroll coordinates, measured when the drag starts. */
  boxes: { top: number; height: number }[];
  from: number;
  to: number;
  startY: number;
  startScroll: number;
  pointerY: number;
  active: boolean;
  frame: number;
};

function lineRows(list: HTMLElement) {
  return [...list.querySelectorAll<HTMLElement>("[data-line]")];
}

/** Ends a running slide, so the row is measured where it really is. */
function stopMotion(row: HTMLElement) {
  for (const animation of row.getAnimations()) animation.cancel();
}

/** Slides a row from where it was seen (`fromTop`) to its place. */
function settle(row: HTMLElement, fromTop: number) {
  const distance = fromTop - row.getBoundingClientRect().top;
  if (Math.abs(distance) < 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  row.animate(
    [{ transform: `translateY(${distance}px)` }, { transform: "none" }],
    { duration: 160, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  );
}

/**
 * Reorders the `[data-line]` rows of a scrollable list by a drag handle inside
 * each row, with mouse, touch, pen or the arrow keys. The rows are moved with inline
 * transforms while dragging and the order changes once, on drop, so the
 * (large) screen that owns the list is not rendered on every pointer move.
 */
export function useLineReorder({ keys, onMove }: {
  keys: readonly string[];
  onMove: (fromKey: string, toKey: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);

  /** Ends the drag and puts the rows back where the current order has them. */
  const release = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return null;
    dragRef.current = null;
    cancelAnimationFrame(drag.frame);
    for (const row of drag.rows) {
      row.style.transition = "";
      row.style.transform = "";
      row.removeAttribute("data-dragging");
    }
    if (drag.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
    return drag;
  }, []);

  const cancel = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    const row = drag.rows[drag.from];
    const top = row?.getBoundingClientRect().top ?? 0;
    release();
    if (drag.active && row?.isConnected) settle(row, top);
  }, [release]);

  // Another draft was opened, or a line was added or removed, during the drag.
  const order = keys.join("\n");
  useEffect(() => cancel, [cancel, order]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || !dragRef.current?.active) return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [cancel]);

  function update(drag: Drag) {
    const { boxes, from, rows, list } = drag;
    const last = boxes[boxes.length - 1];
    const offset = Math.min(
      Math.max(drag.pointerY - drag.startY + list.scrollTop - drag.startScroll, boxes[0].top - boxes[from].top),
      last.top + last.height - boxes[from].top - boxes[from].height,
    );
    drag.to = dragTargetIndex(boxes, from, offset);
    rows.forEach((row, index) => {
      if (index === from) {
        row.style.transform = `translateY(${offset}px)`;
        return;
      }
      const shift = index > from && index <= drag.to ? -boxes[from].height
        : index < from && index >= drag.to ? boxes[from].height
          : 0;
      row.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  }

  /** Scrolls while the pointer rests near the top or bottom edge of a long list. */
  function autoScroll() {
    const drag = dragRef.current;
    if (!drag?.active) return;
    const box = drag.list.getBoundingClientRect();
    const above = box.top + EDGE_SIZE - drag.pointerY;
    const below = drag.pointerY - (box.bottom - EDGE_SIZE);
    const depth = above > 0 ? -above : below > 0 ? below : 0;
    if (depth) {
      const before = drag.list.scrollTop;
      drag.list.scrollTop += Math.max(-1, Math.min(1, depth / EDGE_SIZE)) * EDGE_MAX_SPEED;
      if (drag.list.scrollTop !== before) update(drag);
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function start(drag: Drag) {
    drag.rows.forEach(stopMotion);
    const listTop = drag.list.getBoundingClientRect().top - drag.list.scrollTop;
    drag.boxes = drag.rows.map((row) => {
      const box = row.getBoundingClientRect();
      return { top: box.top - listTop, height: box.height };
    });
    drag.startScroll = drag.list.scrollTop;
    drag.active = true;
    drag.rows.forEach((row, index) => {
      row.style.transition = index === drag.from ? "none" : SHIFT_TRANSITION;
    });
    drag.rows[drag.from].setAttribute("data-dragging", "");
    drag.frame = requestAnimationFrame(autoScroll);
  }

  const handleProps = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const list = listRef.current;
      if (event.button !== 0 || !event.isPrimary || !list || dragRef.current) return;
      const rows = lineRows(list);
      const from = rows.findIndex((row) => row.contains(event.currentTarget));
      if (from < 0 || rows.length < 2) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = {
        pointerId: event.pointerId,
        handle: event.currentTarget,
        list,
        rows,
        boxes: [],
        from,
        to: from,
        startY: event.clientY,
        startScroll: list.scrollTop,
        pointerY: event.clientY,
        active: false,
        frame: 0,
      };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      drag.pointerY = event.clientY;
      if (!drag.active) {
        if (Math.abs(event.clientY - drag.startY) < MOVE_THRESHOLD) return;
        start(drag);
      }
      update(drag);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const { active, from, rows, to } = drag;
      if (!active || from === to) {
        cancel();
        return;
      }
      const row = rows[from];
      const top = row.getBoundingClientRect().top;
      const key = row.dataset.line;
      const toKey = rows[to].dataset.line;
      release();
      // Same frame as clearing the transforms, so no row flashes at its old place.
      if (key && toKey) flushSync(() => onMove(key, toKey));
      settle(row, top);
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (dragRef.current || event.altKey || event.ctrlKey || event.metaKey) return;
      const handle = event.currentTarget;
      const row = handle.closest<HTMLElement>("[data-line]");
      const key = row?.dataset.line;
      if (!row || !key) return;
      const from = keys.indexOf(key);
      const to = event.key === "ArrowUp" ? from - 1
        : event.key === "ArrowDown" ? from + 1
          : event.key === "Home" ? 0
            : event.key === "End" ? keys.length - 1
              : null;
      if (to === null || from < 0) return;
      event.preventDefault();
      if (to === from || to < 0 || to >= keys.length) return;
      const top = row.getBoundingClientRect().top;
      flushSync(() => onMove(key, keys[to]));
      // Moving the row in the document can take the focus away from its handle.
      handle.focus({ preventScroll: true });
      stopMotion(row);
      row.scrollIntoView({ block: "nearest" });
      settle(row, top);
    },
  };

  return { listRef, handleProps };
}
