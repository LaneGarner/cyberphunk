import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Keep CRA's output folder so the current host settings still find the build.
  build: { outDir: "build" },
});
