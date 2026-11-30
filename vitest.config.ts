import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The app's PostCSS file is a Next/Tailwind plugin array; the unit tests do
  // not render CSS, so skip loading it.
  css: { postcss: { plugins: [] } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    reporters: "dot",
  },
  resolve: {
    alias: {
      "@": path.resolve(process.cwd(), "src"),
    },
  },
});
