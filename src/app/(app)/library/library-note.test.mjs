import { expect, test } from "bun:test";
import { mediaLibraryItemPatchSchema } from "@/lib/media/library-schema";
import { libraryCanEditNote, MEDIA_LIBRARY_NOTE_MAX_LENGTH } from "./library-utils";

const id = "11111111-1111-4111-8111-111111111111";

test("managers edit notes of uploaded files only", () => {
  expect(libraryCanEditNote({}, true)).toBe(true);
  expect(libraryCanEditNote({}, false)).toBe(false);
  expect(libraryCanEditNote({ source: { type: "product", id, label: "Đèn" } }, true)).toBe(false);
});

test("a note edit changes nothing else, and an empty note clears it", () => {
  expect(mediaLibraryItemPatchSchema.parse({ id, note: " Giá mới " })).toEqual({ id, note: "Giá mới" });
  expect(mediaLibraryItemPatchSchema.parse({ id, note: "" })).toEqual({ id, note: null });
});

test("the editor allows exactly the length the API accepts", () => {
  const accepts = (length) => mediaLibraryItemPatchSchema.safeParse({ id, note: "a".repeat(length) }).success;
  expect(accepts(MEDIA_LIBRARY_NOTE_MAX_LENGTH)).toBe(true);
  expect(accepts(MEDIA_LIBRARY_NOTE_MAX_LENGTH + 1)).toBe(false);
});
