// The dev server passes requests on to Decaid. Nobody but the dev page may use it, or any website open in the same browser
// could control the machine.
// @vitest-environment node

import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { createServer as createDevServer } from "vite";
import { beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { WebSocket, WebSocketServer } from "ws";

const root = join(import.meta.dirname, "..");
const DEV_PAGE = "http://localhost:5173";
/** Another address of the dev page, as when it's opened on a phone. */
const PHONE_PAGE = "https://phone.example:5173";
const PATHS = ["/api/v1/machine/state", "/ws/v1/machine/snapshot"] as const;

/** What reached the stand-in for Decaid. */
let reached: IncomingMessage[];
let devServer: string;
beforeEach(async () => {
  reached = [];
  const decaid = createServer((request, response) => {
    reached.push(request);
    response.end("{}");
  });
  const sockets = new WebSocketServer({ server: decaid });
  sockets.on("connection", (socket, request) => {
    reached.push(request);
    socket.close();
  });
  await once(decaid.listen(0, "127.0.0.1"), "listening");
  onTestFinished(() => void decaid.close());

  vi.stubEnv("DECAID_URL", `http://127.0.0.1:${(decaid.address() as AddressInfo).port}`);
  vi.stubEnv("DEV_ORIGIN", PHONE_PAGE);
  const server = await createDevServer({
    root,
    configFile: join(root, "vite.config.ts"),
    logLevel: "silent",
    // Any free port, so that this can run beside a dev server.
    server: { port: 0, strictPort: false, host: "127.0.0.1" },
  });
  onTestFinished(async () => {
    vi.unstubAllEnvs();
    await server.close();
  });
  await server.listen();
  devServer = `127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`;
});

/** Asks through the dev server, as a page from `origin` would, and waits until it's over. */
async function ask(path: (typeof PATHS)[number], origin: string): Promise<void> {
  if (path.startsWith("/ws")) {
    const socket = new WebSocket(`ws://${devServer}${path}`, { origin });
    socket.on("error", () => {});
    await new Promise((resolve) => socket.on("close", resolve));
  } else {
    const headers = { Origin: origin, Referer: `${origin}/`, "Sec-Fetch-Site": "same-origin" };
    await fetch(`http://${devServer}${path}`, { headers }).catch(() => {});
  }
}

test.for(PATHS)("passes on what the dev page sends to %s, without its origin", async (path) => {
  await ask(path, DEV_PAGE);
  expect(reached.map(({ url }) => url)).toEqual([path]);
  expect(reached[0]?.headers).not.toHaveProperty("origin");
});

test.for(PATHS)("passes on what the dev page sends to %s from the address in DEV_ORIGIN", async (path) => {
  await ask(path, PHONE_PAGE);
  expect(reached.map(({ url }) => url)).toEqual([path]);
  expect(reached[0]?.headers).not.toHaveProperty("origin");
});

test.for(PATHS)("passes nothing on from another website to %s", async (path) => {
  await ask(path, "https://evil.example");
  // This one goes the same way, and arrives. So if the first were going to, it would have.
  await ask(path, DEV_PAGE);
  expect(reached).toHaveLength(1);
});

test("leaves the other headers that Decaid checks as they are", async () => {
  await ask("/api/v1/machine/state", DEV_PAGE);
  expect(reached[0]?.headers).toMatchObject({ referer: `${DEV_PAGE}/`, "sec-fetch-site": "same-origin" });
});
