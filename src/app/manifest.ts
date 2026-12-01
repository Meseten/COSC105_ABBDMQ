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
      { name: "Pantry", short_name: "Pantry", url: "/pantry" },
      { name: "Ask the assistant", short_name: "Assistant", url: "/assistant" },
      { name: "Community board", short_name: "Community", url: "/community" },
    ],
    // Share text or a recipe link from another app straight into the import form.
    share_target: {
      action: "/recipes",
      method: "GET",
      enctype: "application/x-www-form-urlencoded",
      params: { title: "title", text: "text", url: "url" },
    },
    icons: [
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
      { src: "/favicon.png", sizes: "48x48", type: "image/png" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
