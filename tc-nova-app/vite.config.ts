import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Publish as an additive subfolder; the existing site root is not replaced.
export default defineConfig({
  plugins: [react()],
  base: "/tc-nova-preview/",
  build: {
    outDir: "../tc-nova-preview",
    emptyOutDir: true,
    assetsDir: "assets"
  }
});
