import { NextResponse, type NextRequest } from "next/server";
import { API_URL } from "@/lib/config";
import { TILES } from "@/replay/map-style";

/**
 * Tell the browser what each page may run and contact. A saved map is someone's location
 * history, so a script that got in shouldn't run, and shouldn't be able to send it anywhere.
 *
 * Next.js reads the nonce from the request's header and adds it to its own scripts. That only
 * works for pages rendered per request, which is why the root layout awaits connection().
 */
export function proxy(request: NextRequest) {
  const dev = process.env.NODE_ENV === "development";
  const nonce = btoa(crypto.randomUUID());
  const policy = [
    "default-src 'self'",
    // React uses eval for error stacks, in development only.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // Style attributes can't run code, and Next.js uses them on its error pages.
    "style-src-attr 'unsafe-inline'",
    `connect-src 'self' ${API_URL}/ ${TILES}/${dev ? " ws:" : ""}`,
    "img-src 'self' data: blob:",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  // Everything except static files.
  matcher: "/((?!_next/static|_next/image|maplibre/|sample\\.json|sample-friend\\.json|icon\\.svg|robots\\.txt|sitemap\\.xml|llms\\.txt).*)",
};
