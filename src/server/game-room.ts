import { randomInt } from "node:crypto";
import { CloseCode, Room } from "colyseus";
import { CONFIG } from "../game/config.ts";
import { createGame, type Game } from "../game/state.ts";
import { type Input, step } from "../game/step.ts";
import { roomCodes } from "./codes.ts";
import { PlayerInput, toInput } from "./player-input.ts";
import { copyGame, copyIsland, RoomState } from "./room-state.ts";

const STEPS_PER_SECOND = 30;

/** Runs the rules for up to four players and shows the result to their browsers. */
export class GameRoom extends Room<{ state: RoomState; input: PlayerInput }> {
  override maxClients = CONFIG.maxPlayers;
  override state = new RoomState();
  /** No buffer, because only the newest input counts: it says which keys are down now. */
  override inputs = this.defineInput(PlayerInput, { bufferMaxSize: 0 });
  /**
   * Colyseus disconnects a client that sends more. A browser sends at most 60 inputs in a second.
   * After a gap in the network they all arrive at once, but a gap of 9 seconds already ends the
   * connection (three pings without an answer). So an honest client never gets over 600.
   */
  override maxMessagesPerSecond = 600;

  /** The real game. The state above is only a copy of it. Null while the room waits. */
  #game: Game | null = null;
  #broken = false;

  override onCreate() {
    // Friends join with this id. During `npm run dev` a room keeps its code after a code change.
    this.roomId = roomCodes.reserve(this.roomId);
    this.setFixedTimestep(({ dt }) => this.#moveGame(dt), STEPS_PER_SECOND);
  }

  /** Colyseus calls this for every room that ends, also after an error or a failed onCreate. */
  override onDispose() {
    roomCodes.release(this.roomId);
  }

  override onJoin() {
    this.#startRound();
  }

  override onLeave() {
    this.#startRound();
  }

  /**
   * Colyseus calls this for every error in this room. Without it the whole server would stop.
   * Nobody knows if the game is still right after an error, so the room closes.
   */
  override onUncaughtException(error: Error, method: string) {
    console.error(`Room ${this.roomId} closes after an error in ${method}:`, error);
    if (this.#broken) return;
    this.#broken = true;
    this.#game = null;
    // A room that fails in onCreate never opened, and Colyseus throws it away itself.
    if (method !== "onCreate") this.disconnect(CloseCode.WITH_ERROR);
  }

  /** The seed comes from the server and never from a client. A test can fix it in a subclass. */
  protected nextSeed(): number {
    return randomInt(2 ** 32);
  }

  /**
   * There is no lobby yet, so the rule is simple: whenever somebody joins or leaves, a new round
   * starts with everybody in the room. With too few players the room waits.
   */
  #startRound() {
    if (this.#broken) return;
    const ids = this.clients.map(({ sessionId }) => sessionId);
    this.#game = ids.length < CONFIG.minPlayers ? null : createGame(this.nextSeed(), ids);
    copyIsland(this.#game, this.state);
    copyGame(this.#game, this.state);
  }

  #moveGame(seconds: number) {
    if (!this.#game) return;
    this.#game = step(this.#game, this.#readInputs(), seconds);
    copyGame(this.#game, this.state);
  }

  /** The newest input of every client, under the session id that the server gave it. */
  #readInputs(): Map<string, Input> {
    const inputs = new Map<string, Input>();
    for (const { sessionId } of this.clients) {
      const input = this.inputs.get(sessionId).latest;
      if (input) inputs.set(sessionId, toInput(input));
    }
    return inputs;
  }
}
