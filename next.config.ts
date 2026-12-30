import type { NextConfig } from "next";
import { BASE_PATH } from "./src/basePath";

const { VERCEL_ENV, PROXY_SECRET } = process.env;

/**
 * Sends the live site's visitors through Cloudflare, which limits abuse. Only the Worker there knows
 * the secret, so anyone without it opened the Vercel address directly. Previews stay open.
 */
const throughCloudflare = VERCEL_ENV === "production" && PROXY_SECRET
  ? [{
      source: "/:path*",
      destination: `https://joeis.here${BASE_PATH}/:path*`,
      permanent: false,
      missing: [{
        type: "header" as const,
        key: "x-proxy-secret",
        value: PROXY_SECRET.replace(/[^\w]/g, "\\$&"),
      }],
    }]
  : [];

/** Other sites cannot frame the game or learn a game's link, and browsers keep to declared file types. */
const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

export default {
  basePath: BASE_PATH,
  // Names this build, so open pages can tell when a newer one is live (hotRefresh.ts).
  env: { BUILD_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "local" },
  headers: async () => [{ source: "/:path*", headers: SECURITY_HEADERS }],
  redirects: async () => [
    ...throughCloudflare,
    // Sends addresses without the prefix to the same page under it.
    { source: "/", destination: BASE_PATH, basePath: false, permanent: false },
    { source: "/local", destination: `${BASE_PATH}/local`, basePath: false, permanent: false },
    { source: "/play/:id", destination: `${BASE_PATH}/play/:id`, basePath: false, permanent: false },
  ],
} satisfies NextConfig;
