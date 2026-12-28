import type { NextConfig } from "next";

/**
 * Cabeceras de seguridad para todas las respuestas.
 * La Content-Security-Policy va en middleware.ts (lib/seguridad/csp.ts),
 * porque necesita un nonce distinto en cada petición.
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
  // El curso de formación se lee del disco en tiempo de ejecución (markdown, JSON y PDF).
  outputFileTracingIncludes: {
    "/acompanante/formacion": ["./content/formacion/**/*"],
    "/acompanante/formacion/**": ["./content/formacion/**/*"],
    "/admin/formacion": ["./content/formacion/**/*"],
    "/admin/formacion/**": ["./content/formacion/**/*"],
    "/para-acompanantes/muestra": ["./content/formacion/**/*"],
    "/api/formacion/**": ["./content/formacion/**/*"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
