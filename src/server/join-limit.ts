import { isIPv6 } from "node:net";

/**
 * One address may ask so often in a minute to join a room. A group behind one router shares an
 * address, so this is much more than four friends need. Trying every code would take days.
 */
export const JOINS_PER_MINUTE = 30;
const MINUTE = 60_000;

const TOO_MANY_REQUESTS = 429;
const REASON = "Too many people joined from your network. Wait a minute and try again.";

/** Counts how often every address asks. */
export class JoinLimit {
  /** The oldest minute is always first, because a new one goes to the end. */
  readonly #minutes = new Map<string, { asked: number; end: number }>();

  /** The clock. A test can replace it. */
  now = () => Date.now();

  /** Counts one more try. False when there were too many since the first one, for one minute. */
  allows(address: string): boolean {
    this.#forgetOld();
    const minute = this.#minutes.get(address) ?? { asked: 0, end: this.now() + MINUTE };
    minute.asked++;
    this.#minutes.set(address, minute);
    return minute.asked <= JOINS_PER_MINUTE;
  }

  /** Without this the list would grow for as long as the server runs. */
  #forgetOld() {
    for (const [address, { end }] of this.#minutes) {
      if (end > this.now()) return;
      this.#minutes.delete(address);
    }
  }
}

const joinLimit = new JoinLimit();

/**
 * Answers a request with a refusal when its address asked too often. This runs before Colyseus
 * looks for the room, so a wrong code counts like a right one. Joining is the only thing that a
 * browser does with POST.
 *
 * Only Render tells us an address that nobody can choose. On your own computer there is no limit.
 */
export function refuseTooManyJoins(request: Request): Response | undefined {
  if (request.method !== "POST" || process.env.RENDER !== "true") return;
  if (joinLimit.allows(addressOf(request.headers))) return;
  return Response.json(
    { code: TOO_MANY_REQUESTS, error: REASON },
    { status: TOO_MANY_REQUESTS, headers: { "retry-after": String(MINUTE / 1000) } },
  );
}

/**
 * The address of the visitor. Cloudflare stands in front of every web service on Render and writes
 * this header itself. The address that Colyseus offers is not safe here: it comes from X-Real-IP or
 * from the start of X-Forwarded-For, and a client can send both. Requests without the header share
 * one limit.
 */
export function addressOf(headers: Headers): string {
  const address = headers.get("cf-connecting-ip")?.trim() || "unknown";
  return isIPv6(address) ? networkOf(address) : address;
}

/** A home gets a whole network of IPv6 addresses, so only the first half says who it is. */
function networkOf(address: string): string {
  const [start = "", end] = address.toLowerCase().split("::");
  const first = start.split(":").filter(Boolean);
  const last = end?.split(":").filter(Boolean) ?? [];
  const zeros = end === undefined ? 0 : 8 - first.length - last.length;
  const groups = [...first, ...Array<string>(Math.max(0, zeros)).fill("0"), ...last];
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
}
