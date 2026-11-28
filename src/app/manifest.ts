import type { MetadataRoute } from "next";

/** Installable app manifest: add coci to your home screen and the chrome fades. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "coci, meals from your cocina",
    short_name: "coci",
    description:
      "List the ingredients you already have, set a budget, and coci drafts a day-by-day meal plan plus a shopping list of what is missing.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone"],
    background_color: "#f6f1e5",
    theme_color: "#b97518",
    orientation: "portrait",
    lang: "en-PH",
    categories: ["food", "lifestyle"],
    shortcuts: [
      { name: "Plan a week", short_name: "Plan", url: "/" },
      { name: "Community board", short_name: "Community", url: "/community" },
      { name: "Pantry", short_name: "Pantry", url: "/pantry" },
    ],
    icons: [
      { src: "/favicon.png", sizes: "48x48", type: "image/png" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
