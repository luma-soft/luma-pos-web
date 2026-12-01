import { readSource } from "../../test-support/read-source.mjs";
import { expect, test } from "bun:test";
const src=readSource("./product-search-picker.tsx", import.meta.url);
test("shared product picker keeps iPhone input size and full-size dismiss touch target",()=>{
 expect(src).toContain("pl-10 pr-11 text-base outline-none");
 expect(src).toContain("lg:pr-10 lg:text-sm");
 expect(src).toContain("grid h-11 w-11");
 expect(src).toContain("lg:right-2 lg:h-7 lg:w-7");
});
test("shared offline search and result virtualization semantics are preserved",()=>{
 expect(src).toContain("PRODUCT_SEARCH_DEBOUNCE_MS");
 expect(src).toContain("requestGateRef.current.isLatest(requestId)");
 expect(src).toContain("availableItems.slice(0, visibleCount)");
 expect(src).toContain("role=\"combobox\"");
 expect(src).toContain("renderItem(item, { active, selected })");
});
test("phone picks never summon the keyboard and quantity edits stay in view",()=>{
 const select=src.slice(src.indexOf("function select(item: T"),src.indexOf("function onKeyDown"));
 expect(select).not.toContain("keepSearchFocus");
 expect(src).toContain("onClick={() => select(item)}");
 expect(src.match(/revealFocusedRow\(listRef\.current\)/g)?.length).toBe(2);
});
const keyboard=readSource("../../lib/mobile-keyboard.ts", import.meta.url);
const pickerSources={
 product:src,
 combobox:readSource("../combobox.tsx", import.meta.url),
 select:readSource("../ui/select.tsx", import.meta.url),
 filter:readSource("../../app/(app)/sales/tabs/filter-drawer-shared.tsx", import.meta.url),
};
test("tapping a picker option selects it and dismisses the keyboard in one tap",()=>{
 // The global pointerdown dismissal must skip option lists: blurring mid-tap
 // resizes the viewport and Safari drops the click (keyboard closes, no pick).
 const dismiss=readSource("../dismiss-keyboard-on-outside-press.tsx", import.meta.url);
 expect(dismiss).toContain("[data-keyboard-managed]");
 expect(keyboard).toContain('"data-keyboard-managed": ""');
 expect(keyboard).toContain("flushSync(() => field.blur())");
 expect(keyboard).toContain('if (!isPhoneLayout() || (event.target as HTMLElement).closest("input,textarea,select")) return;');
 // Dragging the list still dismisses the keyboard.
 expect(keyboard).toContain("onTouchMove: () => {");
 for (const [name, source] of Object.entries(pickerSources)) {
  expect(source, name).toContain("{...keyboardManagedListProps}");
  expect(source, name).toContain("{...searchFieldKeyboardProps}");
 }
});
test("picker search fields skip autocorrect and show a Search key",()=>{
 for (const attr of ['autoCorrect: "off"','autoCapitalize: "none"',"spellCheck: false",'enterKeyHint: "search"']) expect(keyboard).toContain(attr);
});
