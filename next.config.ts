import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Tablet z kłódką otwiera `npm run dev:lan` po IP laptopa. Bez tego Next w trybie dev blokuje
  // swoje skrypty dla adresów innych niż localhost i strona zostaje pusta. Typowe sieci lokalne
  // i hotspot iPhone'a (172.20.10.x); na produkcję nie wpływa.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.20.10.*"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
