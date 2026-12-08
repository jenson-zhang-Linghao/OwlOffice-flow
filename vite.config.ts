import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        chinese: "index.html",
        english: "en/index.html",
      },
    },
  },
});
