import { createEndpoint, createRouter, defineServer } from "colyseus";

/** The one process that serves the page and runs the rooms. The Vite plugin starts it. */
export const server = defineServer({
  rooms: {},
  routes: createRouter({
    // The host asks this to find out whether the game is alive.
    health: createEndpoint("/health", { method: "GET" }, async () => ({ status: "ok" })),
  }),
});
