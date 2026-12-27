import { defineConfig } from "vitest/config";

// Tests have their own config, because the plugin in vite.config.ts would start a game server.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
