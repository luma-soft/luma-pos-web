import { expect, test } from "bun:test";

import { libraryImageDisplayUrl, libraryPdfUrls } from "./library-utils";

const image = {
  id: "source:camera-one",
  fileName: "camera.heic",
  mimeType: "image/heic",
  url: "https://media.example/original",
  thumbnailUrl: null,
};

test("HEIC images without thumbnails use the authenticated browser preview", () => {
  expect(libraryImageDisplayUrl(image)).toBe(
    "/api/mobile/library?preview=source%3Acamera-one",
  );
});

test("an existing browser-compatible thumbnail remains preferred", () => {
  expect(libraryImageDisplayUrl({
    ...image,
    thumbnailUrl: "https://media.example/thumbnail.webp",
  })).toBe("https://media.example/thumbnail.webp");
});

test("PDFs are read from this server, through the signed link when it is ours", () => {
  const download = "/api/mobile/library?download=source%3Aone";
  expect(libraryPdfUrls({ id: "source:one", url: "https://pos.example/api/media/local/download?token=a.b" }))
    .toEqual(["/api/media/local/download?token=a.b", download]);
  expect(libraryPdfUrls({ id: "source:one", url: "https://bucket.example/file.pdf?sig=1" })).toEqual([download]);
});
