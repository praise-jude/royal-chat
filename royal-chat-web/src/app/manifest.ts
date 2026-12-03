import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Royal Chat",
    short_name: "Royal Chat",
    description: "Messaging built for the world. Private, fast, and yours.",
    start_url: "/",
    display: "standalone",
    background_color: "#070b24",
    theme_color: "#070b24",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
