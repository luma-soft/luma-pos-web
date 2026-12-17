import { beforeEach, describe, expect, test } from "bun:test";
import { resolveBack, notePathname, resetPathHistory } from "./back-navigation.ts";

const url = (path) => new URL(path, "https://shop.test");

describe("back from a screen with several entry points", () => {
  beforeEach(resetPathHistory);

  test("Navigation API: back to whichever page opened it", () => {
    expect(resolveBack("/notifications", "/more", url("/dashboard"))).toEqual({ kind: "back" });
    expect(resolveBack("/notifications", "/more", url("/more"))).toEqual({ kind: "back" });
  });

  test("Navigation API: no previous in-app entry falls back", () => {
    expect(resolveBack("/notifications", "/more", null)).toEqual({ kind: "replace", href: "/more" });
    expect(resolveBack("/notifications", "/more", url("/notifications?tab=activity"))).toEqual({ kind: "replace", href: "/more" });
  });

  test("without the Navigation API: the tracked previous screen decides", () => {
    notePathname("/notifications");
    expect(resolveBack("/notifications", "/more", undefined)).toEqual({ kind: "replace", href: "/more" });
    resetPathHistory();
    notePathname("/dashboard");
    notePathname("/notifications");
    expect(resolveBack("/notifications", "/more", undefined)).toEqual({ kind: "back" });
    resetPathHistory();
    notePathname("/more");
    notePathname("/notifications");
    expect(resolveBack("/notifications", "/more", undefined)).toEqual({ kind: "back" });
  });
});
