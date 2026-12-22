import { expect, test } from "bun:test";
import { nextRequest } from "./unanswered-request";

test("an identical retry keeps its id and a changed document gets a new one", () => {
  let id = 0;
  const makeId = () => `id-${++id}`;
  const first = nextRequest(null, ["draft-1", { total: 1 }], makeId);
  expect(nextRequest(first, ["draft-1", { total: 1 }], makeId).clientId).toBe("id-1");
  expect(nextRequest(first, ["draft-1", { total: 2 }], makeId).clientId).toBe("id-2");
  expect(nextRequest(first, ["draft-2", { total: 1 }], makeId).clientId).toBe("id-3");
  expect(nextRequest(null, ["draft-1", { total: 1 }], makeId).clientId).toBe("id-4");
});
