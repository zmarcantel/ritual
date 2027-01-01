// The top of the README: the last moment of a flat white, from where there's room for words at the left.

import type { Scene } from "../flat-white.ts";
import { FlatWhite } from "./flat-white.ts";
import { propsFor } from "./kitchen.ts";

const props = await propsFor<Scene>("flat-white");
const stage = new FlatWhite(
  { ...props, size: { width: 1280, height: 400 } },
  { from: [-14, 42, 84], at: [-28.5, 3.4, 19.5], view: 13.6 },
);
await stage.show(stage.frames.length - 1);
globalThis.stage = stage;
