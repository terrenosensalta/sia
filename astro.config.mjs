import { defineConfig } from "astro/config";

const isDev = process.argv.includes("dev");

export default defineConfig({
  site: "https://terrenosensalta.github.io",
  base: isDev ? "/" : "/sia",
  outDir: "./docs",
  output: "static",
  build: {
    format: "directory",
  },
});
