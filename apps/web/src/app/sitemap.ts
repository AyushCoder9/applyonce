import type { MetadataRoute } from "next";
import { deploymentAppUrl } from "@/lib/urls";

const PAGES = ["", "/pricing", "/extension", "/faq", "/for-institutions", "/about", "/contact", "/security", "/privacy", "/terms", "/dpo", "/status"];
export default function sitemap(): MetadataRoute.Sitemap {
  const base = deploymentAppUrl();
  return PAGES.map((p) => ({ url: `${base}${p}`, changeFrequency: p === "" ? "weekly" : "monthly", priority: p === "" ? 1 : p === "/pricing" || p === "/extension" ? 0.8 : 0.5 }));
}
