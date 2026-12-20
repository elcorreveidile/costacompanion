import type { NextConfig } from "next";

/**
 * Cabeceras de seguridad para todas las respuestas.
 * (La CSP completa queda pendiente: Stripe, Google OAuth y los scripts inline
 * de Next exigen ajustarla y probarla antes de activarla.)
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Nadie puede incrustar la web en un iframe (clickjacking). El shell nativo
  // de Capacitor carga la URL como ventana principal, no como iframe.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
