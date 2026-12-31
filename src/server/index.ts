import { createEndpoint, createRouter, defineRoom, defineServer } from "colyseus";
import { GameRoom } from "./game-room.ts";
import { refuseTooManyJoins } from "./join-limit.ts";
import { limitedLogger } from "./limited-logger.ts";

/** The one process that serves the page and runs the rooms. The Vite plugin starts it. */
export const server = defineServer({
  logger: limitedLogger(),
  rooms: { lantern: defineRoom(GameRoom) },
  routes: createRouter(
    {
      // The host asks this to find out whether the game is alive.
      health: createEndpoint("/health", { method: "GET" }, async () => ({ status: "ok" })),
    },
    { onRequest: refuseTooManyJoins },
  ),
});
