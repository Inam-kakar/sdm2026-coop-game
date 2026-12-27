import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cwd = fileURLToPath(new URL("../..", import.meta.url));

// Builds and starts the game in the same way as the host does.
describe("the built game", () => {
  let server: ChildProcess;
  let address: string;
  let output = "";

  beforeAll(async () => {
    // The port of the build is wrong on purpose. Only the port of the start may count.
    const env = { ...process.env, NODE_ENV: undefined, PORT: "1" };
    execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--app"], {
      cwd,
      env,
      stdio: "pipe",
    });

    const port = await freePort();
    address = `http://localhost:${port}`;
    server = spawn(process.execPath, ["dist/server/server.mjs"], {
      cwd,
      env: { ...env, PORT: String(port) },
    });
    const remember = (text: Buffer) => {
      output += text;
    };
    server.stdout?.on("data", remember);
    server.stderr?.on("data", remember);
    await waitFor(`${address}/health`);
  }, 60_000);

  afterAll(() => {
    server?.kill();
  });

  it("answers the health check on the port from PORT", async () => {
    const response = await fetch(`${address}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("serves the page and its script on the same port", async () => {
    const page = await fetch(address);
    expect(page.status).toBe(200);
    const script = /src="(\/assets\/[^"]+\.js)"/.exec(await page.text())?.[1];
    expect(script).toBeDefined();
    const response = await fetch(address + script);
    expect(response.headers.get("content-type")).toContain("javascript");
  });

  /** Asks again and again until the server answers, or shows why it does not. */
  async function waitFor(url: string) {
    for (let tries = 0; tries < 100; tries++) {
      if (server.exitCode !== null) break;
      if (await fetch(url).catch(() => null)) return;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`The server did not start:\n${output}`);
  }
});

function freePort(): Promise<number> {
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
