import { createHash } from "node:crypto";
import type { Profile, ProfileRecord, ProfileStep } from "../../../.decaid/rest.ts";
import type { Service } from "../server/service.ts";
import { DEFAULT_PROFILE } from "./machine.ts";

type R = "GET /api/v1/profiles";

/** Decaid's collection of profiles. These are our own, with every kind of title and purpose that Decaid's have. */
export class MockProfiles implements Service<R, never> {
  readonly state: { all: readonly Profile[] } = { all: PROFILES };
  readonly channels = {};

  readonly routes: Service<R, never>["routes"] = {
    "GET /api/v1/profiles": () => ({ status: 200, body: this.state.all.map(toRecord) }),
  };
}

/** A step that holds this pressure, or this flow. */
const hold = (
  name: string,
  target: { readonly pressure: number } | { readonly flow: number },
  seconds: number,
  temperature: number,
  transition: ProfileStep["transition"] = "fast",
): ProfileStep => ({
  name,
  pump: "pressure" in target ? "pressure" : "flow",
  ...target,
  transition,
  seconds,
  temperature,
  volume: 0,
  sensor: "coffee",
});

const profile = (
  title: string,
  notes: string,
  targetWeight: number,
  steps: ProfileStep[],
  beverage: Profile["beverage_type"] = "espresso",
): Profile => ({
  version: "2",
  title,
  notes,
  author: "Ritual",
  beverage_type: beverage,
  steps,
  target_weight: targetWeight,
  target_volume: 0,
  target_volume_count_start: 0,
  tank_temperature: 0,
});

const until7Bar = (name: string): ProfileStep => ({
  ...hold(name, { flow: 6 }, 15, 85),
  exit: { type: "pressure", condition: "over", value: 7 },
});

const fiveTimes = (): ProfileStep[] =>
  [1, 2, 3, 4, 5].flatMap((time) => [
    ...(time > 1 ? [hold(`Pause ${time - 1}`, { pressure: 0 }, 5, 85)] : []),
    hold(`Rise ${time}`, { pressure: 9 }, 5, 85),
  ]);

export const PROFILES: readonly Profile[] = [
  DEFAULT_PROFILE,
  profile("Lever / Light", "A long, gentle start, and then the pressure falls all the way. For light roasts.", 40, [
    hold("Fill", { pressure: 3 }, 12, 94),
    hold("Rise", { pressure: 9 }, 4, 94, "smooth"),
    hold("Fall", { pressure: 4 }, 24, 92, "smooth"),
  ]),
  profile("Lever / Dark", "Cooler and shorter, so that a dark roast doesn't turn bitter.", 32, [
    hold("Fill", { pressure: 2 }, 8, 86),
    hold("Rise", { pressure: 7 }, 3, 86, "smooth"),
    hold("Fall", { pressure: 3 }, 20, 84, "smooth"),
  ]),
  profile("Bloom/Long rest", "Fills the puck, waits half a minute, and then pours slowly.", 45, [
    hold("Fill", { flow: 4 }, 10, 95),
    hold("Rest", { flow: 0 }, 30, 95),
    hold("Pour", { flow: 2 }, 25, 93, "smooth"),
  ]),
  profile("Flat nine", "Nine bar from start to end, like an old café machine.", 36, [
    hold("Fill", { flow: 6 }, 5, 92),
    hold("Pour", { pressure: 9 }, 28, 92),
  ]),
  profile("Slow and sweet", "", 0, [hold("Fill", { flow: 2 }, 15, 90), hold("Pour", { flow: 1.6 }, 35, 90, "smooth")]),
  profile("Steam only", "Only for steaming, without a shot.", 0, [hold("Nothing", { flow: 0 }, 1, 90)]),
  // With the titles that Decaid's have, because Ritual knows these by name.
  profile(
    "Cleaning/Forward flush",
    "",
    36,
    [until7Bar("Rise 1"), hold("Pause 1", { pressure: 0 }, 12, 85), until7Bar("Rise 2")],
    "cleaning",
  ),
  profile("Cleaning/Forward Flush x5", "", 0, fiveTimes(), "cleaning"),
  profile(
    "Cleaning/Weber Spring Clean",
    "",
    0,
    [hold("Fill", { flow: 8 }, 20, 98), hold("Soak", { flow: 0 }, 100, 98), hold("Flush", { pressure: 0 }, 30, 98)],
    "cleaning",
  ),
  profile("Long pour-over", "", 250, [hold("Pour", { flow: 5 }, 60, 95)], "pourover"),
];

function toRecord(profile: Profile): ProfileRecord {
  const { title, author, notes, ...rest } = profile;
  const hash = (part: unknown) => createHash("sha256").update(JSON.stringify(part)).digest("hex");
  const at = "2027-01-01T08:00:00.000Z";
  return {
    id: `profile:${hash(rest).slice(0, 20)}`,
    profile,
    metadataHash: hash([title, author, notes]),
    compoundHash: hash(profile),
    parentId: null,
    visibility: "visible",
    isDefault: true,
    createdAt: at,
    updatedAt: at,
    metadata: null,
  };
}
