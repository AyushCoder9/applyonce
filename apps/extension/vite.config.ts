import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.config";
import { APP_ORIGINS } from "./src/origins.config";

export default defineConfig({
  plugins: [react(), tailwindcss(), crx({ manifest })],
  define: { __APP_ORIGINS__: JSON.stringify(APP_ORIGINS) },
  build: { outDir: "dist", emptyOutDir: true },
});
