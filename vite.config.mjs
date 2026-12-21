import { configureServer } from "./server/api.mjs";
import pkg from "./package.json" with { type: "json" };
export default {
  optimizeDeps: {
    include: [
      "lucide",
      "@babylonjs/core",
      "@babylonjs/loaders/glTF",
      "@babylonjs/serializers/glTF",
      "idb-keyval",
    ],
  },
  server: {
    cors: false,
    watch: {
      ignored: [
        "**/projects/**",
        "**/game/exports/**",
        "**/game/imports/**",
        "**/game/animations/**",
        "**/game/models/**",
        "**/desktop/**",
      ],
    },
  },
  plugins: [
    {
      name: "echo-local-clips",
      transformIndexHtml: (html) => html.replace("__VERSION__", pkg.version),
      configureServer,
    },
  ],
};
