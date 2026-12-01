import { readSource } from "../test-support/read-source.mjs";
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const source = readSource("./combobox.tsx", import.meta.url);
const filterPickerSource = readFileSync(
  new URL("../app/(app)/sales/tabs/filter-drawer-shared.tsx", import.meta.url),
  "utf8",
);

test("desktop combobox menus escape modal scroll clipping", () => {
  expect(source).toContain("createPortal");
  expect(source).toContain("positionFloatingMenu");
  expect(source).toContain("findScrollBoundary");
});

test("portaled searchable pickers focus their search input after opening", () => {
  for (const pickerSource of [source, filterPickerSource]) {
    expect(pickerSource).toContain("const searchRef = useRef<HTMLInputElement>(null);");
    expect(pickerSource).toContain("searchRef.current?.focus({ preventScroll: true })");
    expect(pickerSource).toContain("ref={searchRef}");
  }
});

test("searchable picker inputs select an existing query on click", () => {
  expect(source).toContain("onClick={selectAllInputOnClick}");
  expect(filterPickerSource).toContain("onClick={selectAllInputOnClick}");
});

test("phone picker sheets open with the list visible, not the keyboard", () => {
  expect(source).toContain("if (!open || !searchable || !isDesktop) return;");
});
