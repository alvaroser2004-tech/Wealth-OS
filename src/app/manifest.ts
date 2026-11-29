import type { MetadataRoute } from "next";

/** Lets the app be added to the iPhone / Android home screen and open full screen, like a native app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wealth OS",
    short_name: "Wealth OS",
    description: "Gestión financiera personal",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f5f7",
    theme_color: "#f5f5f7",
    lang: "es",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
