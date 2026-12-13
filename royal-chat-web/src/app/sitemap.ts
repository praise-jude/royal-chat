import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/welcome", "/download"].map((path) => ({ url: `https://royalchat.royalmancloud.com${path}` }));
}
