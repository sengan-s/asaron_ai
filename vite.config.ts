import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  css: {
    postcss: {
      plugins: []
    }
  },
  build: {
    outDir: "dist",
    emptyOutDir: false,
    rollupOptions: {
      input: {
        sidepanel: path.resolve(__dirname, "sidepanel.html"),
        options: path.resolve(__dirname, "options.html"),
        standalone: path.resolve(__dirname, "standalone.html"),
        artifacts: path.resolve(__dirname, "artifacts.html")
      }
    }
  }
});
