// The film's page. `film.ts` opens it, and asks for one picture after another.

import { openStage, type Stage } from "./stage.ts";

declare global {
  var stage: Stage | undefined;
}

globalThis.stage = await openStage();
