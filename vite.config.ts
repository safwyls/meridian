import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

// base "./" so the build works from any folder under Home Assistant's /local/ route.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwind()],
  build: { outDir: "dist", assetsDir: "", chunkSizeWarningLimit: 1500 },
});
