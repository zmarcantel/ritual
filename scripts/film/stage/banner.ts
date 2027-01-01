// The top of the README: the last moment of the film, from where there's room for words at the left.

import { openStage } from "./stage.ts";

const stage = await openStage({
  size: { width: 1280, height: 400 },
  last: { from: [-14, 42, 84], at: [-28.5, 3.4, 19.5], view: 13.6 },
});
await stage.show(stage.seconds);
globalThis.stage = stage;
