import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
// Deliberately separate experimental localhost host; not used by Pages builds.
export default defineConfig({
  server: {
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
});
