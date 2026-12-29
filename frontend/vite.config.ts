import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  publicDir: "../shared/fonts",
  server: { fs: { allow: [".", "../shared"] } },
});
