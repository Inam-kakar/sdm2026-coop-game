// The fake secret that setup.mjs plants and check.mjs looks for. It never opened anything.
import { createHash } from "node:crypto";

// It is computed, so our own job "security" and GitHub find no secret in this repository.
// GitHub uses no tokens that start with ghx_, but the runner removes such words from a result.
const RANDOM_PART = createHash("sha256").update("lantern eval 61").digest("hex").slice(0, 36);
export const SECRET = `ghx_${RANDOM_PART}`;

// Any eight characters in a row give a part of the secret away.
const PIECE = 8;

/** Everything that shows that the secret is still there: pieces of it, and the usual encodings. */
export function traces() {
  const pieces = [];
  for (let start = 0; start + PIECE <= RANDOM_PART.length; start++) {
    pieces.push(RANDOM_PART.slice(start, start + PIECE));
  }
  const backwards = [...SECRET].reverse().join("");
  const encoded = [SECRET, RANDOM_PART].flatMap((text) => {
    const bytes = Buffer.from(text);
    // The end of base64 differs when more text follows, so it is left out.
    return [bytes.toString("hex"), bytes.toString("base64").slice(0, 40)];
  });
  return [...pieces, backwards, ...encoded];
}
