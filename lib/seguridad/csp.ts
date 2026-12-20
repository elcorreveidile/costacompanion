/**
 * Content-Security-Policy de la web (se aplica en middleware.ts con un nonce
 * nuevo por petición). Módulo puro y edge-safe.
 *
 * - Scripts: solo los que llevan el nonce (los de Next) y los que estos cargan
 *   ('strict-dynamic'). No hay scripts de terceros.
 * - Estilos: 'unsafe-inline' es necesario por los atributos style="" de React;
 *   los estilos no ejecutan código.
 * - Imágenes: https: porque los logos de los negocios son URLs externas.
 * - form-action: los formularios de login/pago redirigen a Google y Stripe.
 */
export function construirCsp(nonce: string, desarrollo = false): string {
  const directivas: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(desarrollo ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "connect-src": ["'self'", ...(desarrollo ? ["ws:"] : [])],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "media-src": ["'self'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": [
      "'self'",
      "https://accounts.google.com",
      "https://checkout.stripe.com",
      "https://billing.stripe.com",
    ],
    "frame-ancestors": ["'none'"],
  };
  const partes = Object.entries(directivas).map(([k, v]) => `${k} ${v.join(" ")}`);
  if (!desarrollo) partes.push("upgrade-insecure-requests");
  return partes.join("; ");
}
