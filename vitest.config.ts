import { defineConfig } from "vitest/config";

// Tests have their own config, because the plugin in vite.config.ts would start a game server.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // The usual 5 seconds are too few when other programs use the whole computer. A test that
    // starts many programs sets a longer limit of its own.
    testTimeout: 20_000,
  },
});
