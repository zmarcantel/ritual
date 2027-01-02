// What the tests against a real Decaid use to talk to it, besides Ritual itself.

import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";
import { setTimeout as wait } from "node:timers/promises";
import { WebSocket } from "ws";
import type { DeviceInfo } from "../../.decaid/websocket-schemas.ts";

export const HOST = "localhost:8080";

/** For a test that waits for the simulated machine, which is as slow as a real one. `npm run real` leaves these out. */
export const LONG = { tag: "@long" } as const;

export interface Reply {
  readonly status: number;
  readonly body: unknown;
}

/** Not with `fetch`: Node's says that it's from a browser, and Decaid refuses a browser that's on another site. */
export async function request(method: string, path: string, body?: unknown): Promise<Reply> {
  const headers = { "Content-Type": "application/json" };
  const sent = httpRequest(`http://${HOST}/api/v1${path}`, { method, headers });
  sent.end(body === undefined ? undefined : JSON.stringify(body));
  const [response] = (await once(sent, "response")) as [import("node:http").IncomingMessage];
  const answer = await text(response);
  return { status: response.statusCode ?? 0, body: answer === "" ? undefined : JSON.parse(answer) };
}

/** `fetch` as an app that isn't a browser has it, so that Ritual's own code can talk to Decaid from a test. */
export async function fetchAsApp(url: string, { method = "GET", headers, body }: RequestInit = {}): Promise<Response> {
  const sent = httpRequest(url, { method, headers: headers as Record<string, string> });
  sent.end(body as string | undefined);
  const [response] = (await once(sent, "response")) as [import("node:http").IncomingMessage];
  return new Response(await text(response), { status: response.statusCode! });
}

/** The same as `request`, for when anything but yes is a mistake. */
export async function ask<Body>(method: string, path: string, body?: unknown): Promise<Body> {
  const reply = await request(method, path, body);
  if (reply.status !== 200 && reply.status !== 201)
    throw new Error(`${method} ${path}: ${reply.status} ${JSON.stringify(reply.body)}`);
  return reply.body as Body;
}

/** The first message on a channel that `isIt` accepts. */
export async function hear<Message>(channel: string, isIt: (message: Message) => boolean = () => true) {
  const socket = new WebSocket(`ws://${HOST}/${channel}`);
  try {
    return await new Promise<Message>((resolve, reject) => {
      socket.on("message", (data) => {
        // It's always a Buffer, unless it's asked for something else.
        const message = JSON.parse((data as Buffer).toString()) as Message;
        if (isIt(message)) resolve(message);
      });
      socket.on("error", reject);
      socket.on("close", () => reject(new Error(`Decaid closed ${channel} first.`)));
    });
  } finally {
    socket.close();
  }
}

const SIMULATED: ReadonlySet<string> = new Set(["MockDe1", "MockScale", "mockSensorBasket", "mockDebugPort"]);

/** Connects Decaid's simulated devices. Throws if there's a real one, before a test can do anything with it. */
export async function connectSimulatedDevices(): Promise<void> {
  await ask("POST", "/settings", { simulatedDevices: ["machine", "scale", "sensor"] });
  await ask("POST", "/devices/scan");
  const devices = await ask<DeviceInfo[]>("GET", "/devices");
  const real = devices.filter(({ id }) => !SIMULATED.has(id));
  if (real.length > 0) throw new Error(`Decaid found a real device: ${real.map(({ name }) => name).join(", ")}`);
  const missing = [...SIMULATED].filter((id) => !devices.some((each) => each.id === id && each.state === "connected"));
  if (missing.length > 0) throw new Error(`Decaid didn't connect ${missing.join(", ")}.`);
}

export async function shotIds(): Promise<string[]> {
  const shots = await ask<{ items: { id: string }[] }>("GET", "/shots?limit=100");
  return shots.items.map(({ id }) => id);
}

const TRIES = 600;

/**
 * Decaid answers before it has looked for its skins. Until then it says that there are none, and can't install one. It always
 * comes with one of its own, so they're there once it lists any.
 */
export async function skinsAreThere(): Promise<void> {
  for (let tries = 0; tries < TRIES; tries += 1) {
    if ((await ask<unknown[]>("GET", "/webui/skins")).length > 0) return;
    await wait(100);
  }
  throw new Error("Decaid lists no skins, not even its own.");
}

/**
 * Installs a zip, and makes it the skin that Decaid shows. Decaid downloads it, so it has to be served for a moment.
 * `makeReachable` is for a Decaid on another device, where 127.0.0.1 is that device.
 */
export async function installSkin(zip: string, makeReachable?: (port: number) => Promise<void>): Promise<void> {
  const content = await readFile(zip);
  const server = createServer((_, response) => response.end(content));
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = server.address() as AddressInfo;
  try {
    await makeReachable?.(port);
    await ask("POST", "/webui/skins/install/url", { url: `http://127.0.0.1:${port}/ritual.zip` });
  } finally {
    server.close();
  }
  await ask("PUT", "/webui/skins/default", { skinId: "ritual" });
}

/** A photo as Ritual keeps it. It's there before Decaid restarts and Ritual is installed, and has to be there afterward. */
export const OLD_PHOTO = {
  id: "0-from-before",
  // One gray pixel.
  picture:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mOor6//DwAFhAKAjM1mJgAAAABJRU5ErkJggg==",
};

/** Beside those that may be there already, which are somebody's own. */
export async function keepOldPhoto(): Promise<void> {
  const { id, picture } = OLD_PHOTO;
  for (const size of ["large", "small"]) await ask("POST", `/store/ritual-photos/${id}.${size}`, { picture });
}
export async function removeOldPhoto(): Promise<void> {
  for (const size of ["large", "small"]) await ask("DELETE", `/store/ritual-photos/${OLD_PHOTO.id}.${size}`);
}

/** What Ritual itself has kept in Decaid. */
export async function kept(): Promise<Record<string, unknown>> {
  const { status, body } = await request("GET", "/store/ritual?full=1");
  return status === 200 ? (body as Record<string, unknown>) : {};
}

/** Decaid keeps it between runs, and then one test, or one that was interrupted, would change how the next begins. */
export async function forgetKept(): Promise<void> {
  for (const name of Object.keys(await kept())) await ask("DELETE", `/store/ritual/${name}`);
}
