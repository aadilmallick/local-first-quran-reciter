import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const isProd = command === "build" && mode === "production";

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(isProd
        ? [
            VitePWA({
              registerType: "autoUpdate",
              injectRegister: "auto",
              devOptions: {
                enabled: false,
              },
              includeAssets: [
                "favicon.svg",
                "quran.png",
                "icons/*.png",
              ],
              manifest: {
                name: "Quran Loop Memorizer",
                short_name: "Quran Loop",
                description:
                  "Local-first Quran memorization and audio loop reciter with offline support.",
                theme_color: "#059669",
                background_color: "#fafaf9",
                display: "standalone",
                start_url: "/",
                scope: "/",
                icons: [
                  {
                    src: "/icons/quran-96x96.png",
                    sizes: "96x96",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-128x128.png",
                    sizes: "128x128",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-144x144.png",
                    sizes: "144x144",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-180x180.png",
                    sizes: "180x180",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-192x192.png",
                    sizes: "192x192",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-256x256.png",
                    sizes: "256x256",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-384x384.png",
                    sizes: "384x384",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-512x512.png",
                    sizes: "512x512",
                    type: "image/png",
                  },
                  {
                    src: "/icons/quran-maskable-512x512.png",
                    sizes: "512x512",
                    type: "image/png",
                    purpose: "maskable",
                  },
                ],
              },
              workbox: {
                globPatterns: [
                  "**/*.{js,css,html,ico,png,svg,woff,woff2,json}",
                ],
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
                navigateFallback: "/index.html",
                navigateFallbackDenylist: [/^\/quran-api\//],
                runtimeCaching: [
                  {
                    urlPattern: ({ url }) =>
                      url.pathname.startsWith("/quran-api/") ||
                      url.hostname === "api.alquran.cloud",
                    handler: "CacheFirst",
                    options: {
                      cacheName: "quran-api-cache",
                      cacheableResponse: {
                        statuses: [200],
                      },
                      expiration: {
                        maxEntries: 500,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                    },
                  },
                  // Do NOT intercept cdn.islamic.network audio with Workbox RangeRequestsPlugin:
                  // the CDN lacks Access-Control-Allow-Origin so <audio> receives opaque (status 0)
                  // responses. Workbox's RangeRequestsPlugin reads opaque response.blob() as 0 bytes
                  // and replies with Content-Range: bytes 0--1/0, causing MEDIA_ELEMENT_ERROR (code 4)
                  // on replay/back-skip. The CDN already sends Cache-Control: max-age=6048000 and
                  // Accept-Ranges: bytes, so native browser HTTP caching handles range requests cleanly.
                  {
                    urlPattern: ({ request, sameOrigin }) =>
                      sameOrigin &&
                      (request.destination === "script" ||
                        request.destination === "style" ||
                        request.destination === "image" ||
                        request.destination === "font"),
                    handler: "CacheFirst",
                    options: {
                      cacheName: "static-assets-cache",
                      cacheableResponse: {
                        statuses: [200],
                      },
                      expiration: {
                        maxEntries: 200,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                    },
                  },
                ],
              },
            }),
          ]
        : []),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      proxy: {
        "/quran-api": {
          target: "https://api.alquran.cloud",
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/quran-api/, ""),
        },
      },
    },
  };
});
