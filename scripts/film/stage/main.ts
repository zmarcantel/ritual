// A film's page. `film.ts` opens it, and asks for one picture after another.

import type { Scene } from "../flat-white.ts";
import type { ScanScene } from "../scan.ts";
import { FlatWhite } from "./flat-white.ts";
import { propsFor } from "./kitchen.ts";
import { Scan } from "./scan.ts";

declare global {
  /** What `film.ts` can ask for. */
  var stage: { show(index: number): Promise<void> } | undefined;
}

const film = new URLSearchParams(location.search).get("film");
globalThis.stage =
  film === "scan" ? new Scan(await propsFor<ScanScene>("scan")) : new FlatWhite(await propsFor<Scene>("flat-white"));
