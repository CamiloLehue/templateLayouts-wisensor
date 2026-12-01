import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: [
      { find: "@/libs", replacement: path.resolve(__dirname, "./libs") },
      { find: "@/apis", replacement: path.resolve(__dirname, "./src/apis") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
});
