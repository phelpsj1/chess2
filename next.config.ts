import type { NextConfig } from "next";
import { BASE_PATH } from "./src/basePath";

export default {
  basePath: BASE_PATH,
  // Names this build, so open pages can tell when a newer one is live (hotRefresh.ts).
  env: { BUILD_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "local" },
  // Sends addresses without the prefix to the same page under it.
  redirects: async () => [
    { source: "/", destination: BASE_PATH, basePath: false, permanent: false },
    { source: "/local", destination: `${BASE_PATH}/local`, basePath: false, permanent: false },
    { source: "/play/:id", destination: `${BASE_PATH}/play/:id`, basePath: false, permanent: false },
  ],
} satisfies NextConfig;
