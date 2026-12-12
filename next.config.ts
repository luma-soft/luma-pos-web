import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const backendOrigin = (process.env.LUMAPOS_BACKEND_URL?.trim()
  || `http://127.0.0.1:${process.env.LUMAPOS_BACKEND_PORT?.trim() || "3001"}`).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Self-hosted releases (ops/macos/build-release.sh) ship the standalone
  // server; other builds keep the default output.
  ...(process.env.LUMAPOS_NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // Cho phép CI/sandbox build ra thư mục khác (mặc định .next)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: {
    root: process.cwd(),
  },
  // API requests (web clients, the iOS app, webhooks) go to the backend
  // service (luma-pos-backend) on this Mac; the browser keeps one origin.
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/api/:path*", destination: `${backendOrigin}/api/:path*` },
      ],
    };
  },
  experimental: {
    // Uploads, exports and AI requests can take longer than the 30 s default.
    proxyTimeout: 10 * 60_000,
    // src/proxy.ts matches /api/*, so Next buffers request bodies for it and
    // by default cuts them at 10 MB: larger photo/video uploads reached the
    // backend truncated and failed. Match the backend's largest media limit
    // (library video, 512 MB) plus multipart overhead.
    proxyClientMaxBodySize: "520mb",
    // Client Router Cache: giữ payload RSC của trang động 5 phút → chuyển tab
    // hiện ngay màn cũ như app iOS; AppDataSyncProvider làm mới ngầm màn đã
    // cũ hơn 30s (không hiện skeleton). Server action revalidate vẫn xoá cache.
    staleTimes: { dynamic: 300, static: 300 },
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
