import { CONFIG } from "../game/config.ts";
import type { GameConnection } from "./connect.ts";
import { draw } from "./draw.ts";
import { createIslandPicture } from "./draw-island.ts";
import type { ShownPlayer } from "./draw-players.ts";
import { type Glide, glideTo, placeOf } from "./glide.ts";
import { createHud } from "./hud.ts";
import { keepIsland } from "./island-keeper.ts";
import type { Message } from "./message.ts";
import { canvasSize, viewOn } from "./view.ts";

export const JOINING = "Joining the game.";

/** Shows the room on a canvas, picture after picture. A sentence replaces it while there is no round. */
export function startGameScreen(parent: HTMLElement, room: GameConnection, message: Message) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw on a canvas");
  parent.prepend(canvas);

  let ground = "";
  const islandFor = keepIsland(createIslandPicture);
  let glides = new Map<string, Glide>();
  let lastTime = performance.now();
  const hud = createHud(parent);
  /** What is wrong with the connection, or "" when it is fine. */
  let trouble = JOINING;

  /** The players at the place where they are on the screen now. */
  function movePlayers(seconds: number): ShownPlayer[] {
    const next = new Map<string, Glide>();
    const shown: ShownPlayer[] = [];
    for (const [id, { number, x, y, facingX, facingY, carries }] of room.state.players.entries()) {
      const glide = glideTo(glides.get(id), { x, y }, seconds);
      next.set(id, glide);
      shown.push({
        number,
        position: placeOf(glide),
        facing: { x: facingX, y: facingY },
        carries,
        own: id === room.sessionId,
      });
    }
    glides = next;
    return shown;
  }

  /** The size is read for every picture, so a new window size or zoom needs no extra code. */
  function fitCanvas(pixelRatio: number) {
    const page = { width: canvas.clientWidth, height: canvas.clientHeight };
    const { width, height } = canvasSize(page, pixelRatio);
    // Setting the size clears the canvas and costs time, so only do it when it is a new one.
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }

  function showSentence(sentence: string) {
    canvas.hidden = true;
    hud.hide();
    message.show(sentence);
  }

  /** Until the lobby has a screen of its own. */
  function lobbyText(): string {
    const { seats, host } = room.state;
    const here = `Players here: ${seats.size} of ${CONFIG.maxPlayers}. Friends join with the code ${room.roomId}.`;
    if (host !== room.sessionId) return `${here} Wait until the host starts the round.`;
    return `${here} Press Enter to start with at least ${CONFIG.minPlayers} players.`;
  }

  function showPicture(context: CanvasRenderingContext2D, time: number) {
    const seconds = (time - lastTime) / 1000;
    lastTime = time;
    // Before the first state arrives there is nothing to read.
    if (trouble) return showSentence(trouble);
    const { state } = room;
    if (state.ground !== ground) {
      ground = state.ground;
      glides.clear();
    }
    const players = movePlayers(seconds);
    const own = players.find((player) => player.own);
    if (state.phase === "lobby" || !own) return showSentence(lobbyText());
    canvas.hidden = false;
    message.hide();
    const { devicePixelRatio } = window;
    fitCanvas(devicePixelRatio);
    const view = viewOn(own.position, canvas);
    const island = islandFor(ground, view.scale, time);
    const lighthouse = { x: state.lighthouseX, y: state.lighthouseY };
    const delivered = state.shardsDelivered / state.shardsNeeded;
    const things = [...state.things.values()].map(({ kind, x, y }) => ({
      kind,
      position: { x, y },
    }));
    draw(context, { island, lighthouse, delivered, things, players }, view, devicePixelRatio);
    const me = state.players.get(room.sessionId);
    if (me) hud.show(state, me);
  }

  function loop(context: CanvasRenderingContext2D, time: number) {
    showPicture(context, time);
    requestAnimationFrame((next) => loop(context, next));
  }

  // The server ignores this when it is not the host or not the time to start.
  window.addEventListener("keydown", ({ key }) => {
    if (key === "Enter") room.send("start");
  });
  // The first state comes a moment after joining.
  room.onStateChange.once(() => {
    trouble = "";
  });
  // The connection broke. The SDK tries to get it back for a while, and then the room is left.
  room.onDrop(() => {
    trouble = "The connection is lost. Trying to get it back.";
  });
  room.onReconnect(() => {
    trouble = "";
  });
  room.onLeave(() => {
    trouble = "The connection to the game ended. Reload the page to join again.";
  });
  requestAnimationFrame((time) => loop(context, time));
}
