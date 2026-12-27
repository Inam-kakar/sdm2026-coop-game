import { createServer } from "node:net";

/** Asks the system for a port that nobody uses, so tests never fight over one. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => {
        if (address && typeof address === "object") resolve(address.port);
        else reject(new Error("Found no free port"));
      });
    });
  });
}
