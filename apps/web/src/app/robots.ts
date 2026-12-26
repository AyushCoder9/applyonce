import type { MetadataRoute } from "next";
import { deploymentAppUrl } from "@/lib/urls";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/admin", "/partner", "/api", "/share", "/welcome", "/mock"] }], sitemap: `${deploymentAppUrl()}/sitemap.xml` };
}
