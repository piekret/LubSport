import type { NextConfig } from "next";

// Nagłówki bezpieczeństwa dla każdej odpowiedzi (strony i API).
// Kafelki mapy OSM to zwykłe <img> z innej domeny: żaden z tych nagłówków ich nie blokuje (CSP nie ustawiamy).
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Nikt nie osadzi paneli ani kłódki w ramce na obcej stronie (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  // Kłódka w przeglądarce używa blokady wygaszania ekranu i pełnego ekranu; reszty nie potrzebujemy.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), screen-wake-lock=(self), fullscreen=(self)",
  },
  // HSTS tylko w produkcji: `npm run dev:lan` działa po http://192.168…, a HSTS na localhost psułby inne projekty.
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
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
