import { colyseus } from "colyseus/vite";
import { defineConfig } from "vite";

// The plugin writes this into dist/server/server.mjs as it is. As code it is read when the game
// starts. As a number it would be fixed when the game is built.
const port = "Number(process.env.PORT) || 2567" as unknown as number;

export default defineConfig({
  plugins: [
    colyseus({ serverEntry: "/src/server/index.ts", port, serveClient: true, tunnel: false }),
  ],
});
