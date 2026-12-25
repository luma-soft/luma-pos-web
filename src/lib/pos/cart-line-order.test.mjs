import { describe, expect, test } from "bun:test";
import { dragTargetIndex, movePosCartLine, upsertPosCartLine } from "./cart-line-order";

describe("POS cart line ordering", () => {
  test("places a newly added product at the top", () => {
    const current = [{ id: "first", quantity: 1 }, { id: "second", quantity: 1 }];
    const next = upsertPosCartLine(
      current,
      (line) => line.id === "new",
      () => ({ id: "new", quantity: 1 }),
      (line) => ({ ...line, quantity: line.quantity + 1 }),
    );
    expect(next.map((line) => line.id)).toEqual(["new", "first", "second"]);
  });

  test("moves a reselected product to the top while incrementing it", () => {
    const current = [{ id: "first", quantity: 1 }, { id: "second", quantity: 1 }];
    const next = upsertPosCartLine(
      current,
      (line) => line.id === "second",
      () => ({ id: "second", quantity: 1 }),
      (line) => ({ ...line, quantity: line.quantity + 1 }),
    );
    expect(next).toEqual([{ id: "second", quantity: 2 }, { id: "first", quantity: 1 }]);
  });
});

describe("POS cart line dragging", () => {
  const lines = ["a", "b", "c", "d"].map((key) => ({ key }));
  const order = (next) => next.map((line) => line.key).join("");

  test("takes the place of the target line in both directions", () => {
    expect(order(movePosCartLine(lines, "a", "c"))).toBe("bcad");
    expect(order(movePosCartLine(lines, "d", "b"))).toBe("adbc");
    expect(order(movePosCartLine(lines, "a", "d"))).toBe("bcda");
    expect(order(lines)).toBe("abcd");
  });

  test("keeps the same array when nothing moves or a line is gone", () => {
    expect(movePosCartLine(lines, "b", "b")).toBe(lines);
    expect(movePosCartLine(lines, "x", "b")).toBe(lines);
    expect(movePosCartLine(lines, "b", "x")).toBe(lines);
  });

  test("swaps past the middle of a neighbour, also with uneven heights", () => {
    const rows = [{ top: 0, height: 60 }, { top: 60, height: 100 }, { top: 160, height: 60 }];
    expect(dragTargetIndex(rows, 0, 0)).toBe(0);
    expect(dragTargetIndex(rows, 0, 50)).toBe(0);
    expect(dragTargetIndex(rows, 0, 51)).toBe(1);
    expect(dragTargetIndex(rows, 0, 160)).toBe(2);
    expect(dragTargetIndex(rows, 2, -50)).toBe(2);
    expect(dragTargetIndex(rows, 2, -51)).toBe(1);
    expect(dragTargetIndex(rows, 2, -160)).toBe(0);
  });
});
