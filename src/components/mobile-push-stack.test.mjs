import { afterEach, beforeEach, expect, test } from "bun:test";

/** The phone page ([data-route-layer]), or a screen rendered inside it or over it. */
class FakeElement {
  #classes = new Set();
  classList = {
    add: (...names) => names.forEach((name) => this.#classes.add(name)),
    remove: (...names) => names.forEach((name) => this.#classes.delete(name)),
    contains: (name) => this.#classes.has(name),
  };
  constructor(page = null) { this.page = page; }
  closest(selector) { return selector === "[data-route-layer]" ? this.page : null; }
  get motion() { return [...this.#classes]; }
}

let page;
let timers;
let phone;
let pushed;
beforeEach(() => {
  page = new FakeElement();
  timers = [];
  phone = true;
  pushed = [];
  Object.assign(globalThis, {
    document: { querySelector: (selector) => selector === "[data-route-layer]" ? page : null },
    window: {
      matchMedia: (query) => ({ matches: query.includes("max-width") && phone }),
      setTimeout: (run) => timers.push(run),
    },
  });
});
afterEach(() => {
  pushed.forEach(popUnderlay); // a failed test leaves nothing behind for the next one
  Reflect.deleteProperty(globalThis, "document");
  Reflect.deleteProperty(globalThis, "window");
});

const { isRouteScreen, popUnderlay, pushUnderlay } = await import("./mobile-push-stack.tsx");
function push(owner, screen) {
  pushed.push(owner);
  pushUnderlay(owner, screen);
}

test("a screen pushed over the page moves it aside until the last one has left", () => {
  const order = {};
  const product = {};
  push(order, new FakeElement());
  expect(page.motion).toEqual(["ios-under-pushed"]);
  push(product, new FakeElement());
  popUnderlay(product);
  expect(page.motion).toEqual(["ios-under-pushed"]);
  popUnderlay(order);
  expect(page.motion).toEqual(["ios-under-returning"]);
  timers.forEach((run) => run());
  expect(page.motion).toEqual([]);
});

test("a detail that is the page itself stays in view", () => {
  const detail = {};
  const screen = new FakeElement(page);
  expect(isRouteScreen(screen)).toBe(true);
  expect(isRouteScreen(new FakeElement())).toBe(false);
  expect(isRouteScreen(null)).toBe(false);
  push(detail, screen);
  expect(page.motion).toEqual([]);
  popUnderlay(detail);
  expect(page.motion).toEqual([]);
});

test("it stays in view under an order opened over it, whichever of them mounts first", () => {
  const detail = { screen: new FakeElement(page) };
  const order = { screen: new FakeElement() };
  for (const mounted of [[detail, order], [order, detail]]) {
    for (const owner of mounted) push(owner, owner.screen);
    expect(page.motion).toEqual([]);
    popUnderlay(order);
    expect(page.motion).toEqual([]);
    popUnderlay(detail);
    expect(page.motion).toEqual([]);
  }
});

test("computers never move the page", () => {
  phone = false;
  const order = {};
  push(order, new FakeElement());
  expect(page.motion).toEqual([]);
  popUnderlay(order);
  expect(page.motion).toEqual([]);
});
