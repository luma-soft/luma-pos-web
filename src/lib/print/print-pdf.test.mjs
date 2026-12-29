import { describe, expect, test } from "bun:test";
import { paginate } from "./paginate.ts";
import { buildImagePdf } from "./pdf-file.ts";

describe("paginate", () => {
  test("keeps a short document on one page", () => {
    expect(paginate(400, 1000)).toEqual([{ top: 0, bottom: 400 }]);
  });

  test("moves the cut above a row that would be split", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ top: i * 30, bottom: (i + 1) * 30 }));
    expect(paginate(300, 100, { keepTogether: rows })).toEqual([
      { top: 0, bottom: 90 },
      { top: 90, bottom: 180 },
      { top: 180, bottom: 270 },
      { top: 270, bottom: 300 },
    ]);
  });

  test("cuts a block taller than a page and still ends", () => {
    expect(paginate(250, 100, { keepTogether: [{ top: 0, bottom: 250 }] })).toEqual([
      { top: 0, bottom: 100 },
      { top: 100, bottom: 200 },
      { top: 200, bottom: 250 },
    ]);
  });

  test("starts a new page at each forced break", () => {
    expect(paginate(300, 1000, { forcedBreaks: [200, 100] })).toEqual([
      { top: 0, bottom: 100 },
      { top: 100, bottom: 200 },
      { top: 200, bottom: 300 },
    ]);
  });
});

describe("buildImagePdf", () => {
  const page = { jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), pixelWidth: 10, pixelHeight: 20, pageWidth: 210, pageHeight: 297, left: 12, top: 12, width: 186, height: 100 };

  test("writes one A4 page per picture, with a cross-reference table that points at each object", () => {
    const text = new TextDecoder("latin1").decode(buildImagePdf([page, page]));
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.match(/\/Type \/Page /g)).toHaveLength(2);
    expect(text).toContain("/MediaBox [0 0 595.28 841.89]");
    const start = Number(text.match(/startxref\n(\d+)/)[1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    const offsets = [...text.slice(start).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((offset, index) => expect(text.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true));
  });
});
