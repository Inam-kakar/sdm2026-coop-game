import { randomInt } from "node:crypto";
import { type Client, CloseCode, Room, ServerError } from "colyseus";
import { CONFIG } from "../game/config.ts";
import {
  LOBBY,
  playRound,
  type Round,
  replacePlayer,
  returnToLobby,
  startRound,
} from "../game/round.ts";
import type { Game } from "../game/state.ts";
import type { Input } from "../game/step.ts";
import { Bots } from "./bots.ts";
import { roomCodes } from "./codes.ts";
import { PlayerInput, toInput } from "./player-input.ts";
import { FULL, RUNNING } from "./refusals.ts";
import { copyIsland, copyRound, copySeats, RoomState } from "./room-state.ts";
import { Seats } from "./seats.ts";

const STEPS_PER_SECOND = 30;

/** The lobby and the rounds of one team. It runs the rules and shows the result to the browsers. */
export class GameRoom extends Room<{ state: RoomState; input: PlayerInput }> {
  /**
   * Colyseus locks a room with this many clients and then gives no useful reason. So it is more
   * than there are seats, and onJoin refuses the others itself.
   */
  override maxClients = CONFIG.maxPlayers * 2;
  override state = new RoomState();
  /** No buffer, because only the newest input counts: it says which keys are down now. */
  override inputs = this.defineInput(PlayerInput, { bufferMaxSize: 0 });
  /**
   * Colyseus disconnects a client that sends more. A browser sends at most 60 inputs in a second.
   * After a gap in the network they all arrive at once, but a gap of 9 seconds already ends the
   * connection (three pings without an answer). So an honest client never gets over 600.
   */
  override maxMessagesPerSecond = 600;

  /** What a browser can ask for. A message with another name ends its connection. */
  override messages = {
    start: ({ sessionId }: Client) => this.#start(sessionId),
    again: ({ sessionId }: Client) => this.#again(sessionId),
    addBot: ({ sessionId }: Client) => this.#changeBots(sessionId, () => this.#seats.addBot()),
    removeBot: ({ sessionId }: Client, key: unknown) =>
      this.#changeBots(sessionId, () => this.#seats.removeBot(key)),
  };

  /** The real round and the real seats. The state above is only a copy of them. */
  #round: Round = LOBBY;
  readonly #seats = new Seats();
  readonly #bots = new Bots();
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

  /** A person gets a free seat in the lobby, or else takes over from a bot, also during a round. */
  override onJoin({ sessionId }: Client, options?: { name?: unknown }) {
    if (this.#round.phase === "lobby" && !this.#seats.full) {
      this.#seats.add(sessionId, options?.name);
    } else {
      const bot = this.#seats.replaceBot(sessionId, options?.name);
      if (!bot) {
        const { code, text } = this.#round.phase === "lobby" ? FULL : RUNNING;
        throw new ServerError(code, text);
      }
      this.#round = replacePlayer(this.#round, bot, sessionId);
      copyRound(this.#round, this.state);
    }
    copySeats(this.#seats, this.state);
  }

  /** During a round the player stays on the island and stands still. */
  override onLeave({ sessionId }: Client) {
    if (this.#round.phase === "lobby") this.#seats.remove(sessionId);
    else this.#seats.leave(sessionId);
    copySeats(this.#seats, this.state);
  }

  /**
   * Colyseus calls this for every error in this room. Without it the whole server would stop.
   * Nobody knows if the game is still right after an error, so the room closes.
   */
  override onUncaughtException(error: Error, method: string) {
    // The room refused somebody on purpose, and Colyseus tells them. Nothing is broken.
    if (error.cause instanceof ServerError) return;
    console.error(`Room ${this.roomId} closes after an error in ${method}:`, error);
    if (this.#broken) return;
    this.#broken = true;
    // A room that fails in onCreate never opened, and Colyseus throws it away itself.
    if (method !== "onCreate") this.disconnect(CloseCode.WITH_ERROR);
  }

  /** The seed comes from the server and never from a client. A test can fix it in a subclass. */
  protected nextSeed(): number {
    return randomInt(2 ** 32);
  }

  /** Starts the round when the host asks and the team is big enough. Everything else is ignored. */
  #start(sessionId: string) {
    const ids = this.#seats.list.map(({ key }) => key);
    const allowed = this.#round.phase === "lobby" && sessionId === this.#seats.host;
    if (this.#broken || !allowed || ids.length < CONFIG.minPlayers) return;
    this.#round = startRound(this.#round, this.nextSeed(), ids);
    this.#bots.forget();
    this.#showNewRound();
  }

  /** After the end the host brings the team back to the lobby. The code and the seats stay. */
  #again(sessionId: string) {
    if (this.#broken || this.#round.phase !== "ended" || sessionId !== this.#seats.host) return;
    this.#round = returnToLobby(this.#round);
    this.#seats.freeGone();
    copySeats(this.#seats, this.state);
    this.#showNewRound();
  }

  /** Only the host adds and removes bots, and only in the lobby. */
  #changeBots(sessionId: string, change: () => void) {
    if (this.#round.phase !== "lobby" || sessionId !== this.#seats.host) return;
    change();
    copySeats(this.#seats, this.state);
  }

  #moveGame(seconds: number) {
    if (this.#broken || this.#round.phase !== "playing") return;
    this.#round = playRound(this.#round, this.#readInputs(this.#round.game), seconds);
    copyRound(this.#round, this.state);
  }

  /** The map comes or goes here, and never in a step. */
  #showNewRound() {
    copyIsland(this.#round.phase === "lobby" ? null : this.#round.game, this.state);
    copyRound(this.#round, this.state);
  }

  /** The newest input of every client, under the session id that the server gave it, and the bots. */
  #readInputs(game: Game): Map<string, Input> {
    const bots = this.#seats.list.filter(({ bot }) => bot).map(({ key }) => key);
    const inputs = new Map(this.#bots.inputs(game, bots));
    for (const { sessionId } of this.clients) {
      const input = this.inputs.get(sessionId).latest;
      if (input) inputs.set(sessionId, toInput(input));
    }
    return inputs;
  }
}
