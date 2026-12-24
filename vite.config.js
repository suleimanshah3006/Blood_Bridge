import { defineConfig } from "vite";
import { resolve } from "path";

const pages = ["index", "signup", "request", "feed", "profile", "stories", "saved", "settings"];

export default defineConfig({
  build: {
    target: "esnext",
    rollupOptions: {
      input: Object.fromEntries(pages.map((p) => [p, resolve(__dirname, p + ".html")])),
    },
  },
});
