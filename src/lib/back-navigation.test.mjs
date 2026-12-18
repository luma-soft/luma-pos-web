import { beforeEach, describe, expect, test } from "bun:test";
import { resolveBack, notePathname, resetPathHistory } from "./back-navigation.ts";

const url = (path) => new URL(path, "https://shop.test");

describe("back from a screen with several entry points", () => {
  beforeEach(resetPathHistory);

  test("Navigation API: back to whichever page opened it", () => {
    expect(resolveBack("/notifications", "/more", [url("/dashboard")])).toEqual({ kind: "back", steps: 1 });
    expect(resolveBack("/notifications", "/more", [url("/more")])).toEqual({ kind: "back", steps: 1 });
    expect(resolveBack("/reports", "/more", [url("/dashboard"), url("/more")])).toEqual({ kind: "back", steps: 1 });
  });

  test("Navigation API: tab and period switches on the same screen are skipped", () => {
    const previous = [url("/reports?tab=products"), url("/reports?period=7d"), url("/dashboard")];
    expect(resolveBack("/reports", "/more", previous)).toEqual({ kind: "back", steps: 3 });
  });

  test("Navigation API: no previous in-app entry falls back", () => {
    expect(resolveBack("/notifications", "/more", [])).toEqual({ kind: "replace", href: "/more" });
    expect(resolveBack("/notifications", "/more", [url("/notifications?tab=activity")])).toEqual({ kind: "replace", href: "/more" });
    expect(resolveBack("/reports", "/more", [url("/reports?tab=orders"), null, url("/dashboard")])).toEqual({ kind: "replace", href: "/more" });
    expect(resolveBack("/reports", "/more", [null])).toEqual({ kind: "replace", href: "/more" });
  });

  test("without the Navigation API: the tracked previous screen decides", () => {
    notePathname("/notifications");
    expect(resolveBack("/notifications", "/more", undefined)).toEqual({ kind: "replace", href: "/more" });
    resetPathHistory();
    notePathname("/dashboard");
    notePathname("/notifications");
    expect(resolveBack("/notifications", "/more", undefined)).toEqual({ kind: "back", steps: 1 });
    resetPathHistory();
    notePathname("/more");
    notePathname("/notifications");
    expect(resolveBack("/notifications", "/more", undefined)).toEqual({ kind: "back", steps: 1 });
  });
});
