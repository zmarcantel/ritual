import { once } from "node:events";
import { WebSocket } from "ws";
import type { MockDecaid } from "./server.ts";
import { toText } from "./text.ts";

// What the mock's own tests use to talk to it.

/** Sends a request, and gives the answer's status and what its JSON says. */
export async function request(mock: MockDecaid, method: string, path: string, body?: object) {
  const response = await fetch(`http://${mock.host}${path}`, { method, body: body ? JSON.stringify(body) : null });
  const text = await response.text();
  return { status: response.status, body: text === "" ? undefined : (JSON.parse(text) as unknown) };
}

/** Listens to a channel. */
export async function listen(mock: MockDecaid, channel: string) {
  const socket = new WebSocket(`ws://${mock.host}/${channel}`);
  const messages: unknown[] = [];
  socket.on("message", (data) => messages.push(JSON.parse(toText(data))));
  const closed = new Promise<number>((resolve) => socket.on("close", resolve));
  await once(socket, "open");
  return {
    /** Why the connection was closed, once it is: 1005 if it was on purpose, and 1006 if it was dropped. */
    closed,
    /** Everything that has come so far, for after it's closed. */
    messages,
    /** What has come since it was last asked, once everything sent so far has arrived. */
    received: async () => {
      // The answer to a ping comes after everything that was sent before it.
      socket.ping();
      await once(socket, "pong");
      return messages.splice(0);
    },
  };
}
