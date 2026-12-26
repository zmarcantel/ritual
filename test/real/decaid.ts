// What the tests against a real Decaid use to talk to it, besides Ritual itself.

import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { text } from "node:stream/consumers";
import { WebSocket } from "ws";
import type { DeviceInfo } from "../../.decaid/websocket-schemas.ts";

export const HOST = "localhost:8080";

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

/** The same, for when anything but yes is a mistake. */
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
