import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// /map isn't blocked here: crawlers have to open it to see that it asks not to be indexed.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${siteUrl()}/sitemap.xml` };
}
