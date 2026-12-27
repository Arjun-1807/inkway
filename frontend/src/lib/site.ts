/**
 * The public address of the site, without a trailing slash. Vercel fills in its own variable, and
 * uses the custom domain once there is one. Server only: the browser never sees either.
 */
export function siteUrl(): string {
  const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  const url = SITE_URL || (VERCEL_PROJECT_PRODUCTION_URL && `https://${VERCEL_PROJECT_PRODUCTION_URL}`);
  return (url || "http://localhost:3000").replace(/\/$/, "");
}
