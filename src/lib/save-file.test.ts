import assert from "node:assert/strict";
import { test } from "node:test";
import { dispositionFileName } from "./save-file";

test("reads the download's file name", () => {
  assert.equal(dispositionFileName('attachment; filename="so-quy-2027-01-01.xlsx"'), "so-quy-2027-01-01.xlsx");
  assert.equal(dispositionFileName("attachment; filename=\"to-khai.xml\"; filename*=UTF-8''t%E1%BB%9D%20khai.xml"), "tờ khai.xml");
  assert.equal(dispositionFileName("attachment; filename=plain.csv; size=3"), "plain.csv");
  assert.equal(dispositionFileName("inline"), null);
  assert.equal(dispositionFileName(null), null);
});
