import type { GameConnection } from "./connect.ts";
import { draw } from "./draw.ts";
import { createIslandPicture } from "./draw-island.ts";
import { lightOf } from "./draw-light.ts";
import type { ShownPlayer } from "./draw-players.ts";
import { createEndScreen } from "./end-screen.ts";
import { type Glide, glideTo, placeOf } from "./glide.ts";
import { createHud } from "./hud.ts";
import { keepIsland } from "./island-keeper.ts";
import { createLobbyScreen } from "./lobby-screen.ts";
import type { Message } from "./message.ts";
import { watchSentence } from "./sentence.ts";
import { canvasSize, viewOn } from "./view.ts";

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
  const lobby = createLobbyScreen(parent, room);
  const end = createEndScreen(parent, room);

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

  function showPicture(context: CanvasRenderingContext2D, time: number) {
    const seconds = (time - lastTime) / 1000;
    lastTime = time;
    // A sentence is shown instead. Before the first state there would also be nothing to read.
    if (canvas.hidden) return;
    const { state } = room;
    if (state.ground !== ground) {
      ground = state.ground;
      glides.clear();
    }
    const players = movePlayers(seconds);
    const own = players.find((player) => player.own);
    if (!own) return;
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
    const light = lightOf(players, state.oil, time / 1000);
    draw(
      context,
      { island, lighthouse, delivered, things, players, light },
      view,
      devicePixelRatio,
    );
    const me = state.players.get(room.sessionId);
    if (me) hud.show(state, me);
  }

  function loop(context: CanvasRenderingContext2D, time: number) {
    showPicture(context, time);
    requestAnimationFrame((next) => loop(context, next));
  }

  watchSentence(room, (sentence) => {
    const phase = sentence ? "" : room.state.phase;
    canvas.hidden = phase !== "playing";
    if (canvas.hidden) hud.hide();
    if (sentence) message.show(sentence);
    else message.hide();
    if (phase === "lobby") lobby.show();
    else lobby.hide();
    if (phase === "ended") end.show();
    else end.hide();
  });
  requestAnimationFrame((time) => loop(context, time));
}
