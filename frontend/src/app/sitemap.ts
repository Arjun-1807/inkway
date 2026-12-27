import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Only the landing page. /map shows whatever is saved in the visitor's own browser. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteUrl()}/` }];
}
