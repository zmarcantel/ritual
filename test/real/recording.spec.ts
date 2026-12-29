// Records a shot, which is also how `test/recordings/simulated-shot.jsonl` was made: this leaves a new one in build/.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { MockDecaid } from "../mock/server/server.ts";
import { startRecording, writeRecording, type Recording } from "../mock/recording.ts";
import type { ShotStateEvent } from "../../.decaid/websocket-schemas.ts";
import { ask, connectSimulatedDevices, hear, HOST, LONG } from "./decaid.ts";

const isIn = (state: string) => hear<ShotStateEvent>("ws/v1/machine/shotState", (event) => event.state === state);

test("everything that Decaid sends during a shot is as the mock expects", LONG, async () => {
  await connectSimulatedDevices();
  await ask("PUT", "/machine/state/idle");
  await isIn("idle");
  await ask("POST", "/settings", { gatewayMode: "tracking" });
  await ask("PUT", "/workflow", { context: { targetYield: 36 } });

  const listening = await startRecording(HOST);
  await ask("PUT", "/machine/state/espresso");
  await isIn("pouring");
  await isIn("idle");
  await listening.stop();

  const { version } = await ask<{ version: string }>("GET", "/info");
  const about = "A shot with Decaid's simulated DE1 and scale, which stops at 36 g.";
  const recording: Recording = { about, decaid: version, messages: listening.messages };
  const directory = join(import.meta.dirname, "../../build/recordings");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "simulated-shot.jsonl"), writeRecording(recording));

  expect(recording.messages.length).toBeGreaterThan(100);
  // It checks each message.
  const mock = await MockDecaid.start();
  expect(() => mock.replay(recording)).not.toThrow();
  await mock.close();
});
