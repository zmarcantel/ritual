// How we'd notice that Decaid no longer deviates. The spec's side is checked by deviations.test.ts, and this is about what
// Decaid does.

export type DecaidVersion = `v${number}.${number}.${number}${"" | `-beta.${number}`}`;

export type Recheck =
  /** Decaid's simulated devices show it too, so the tests against real Decaid can check it (R00025). */
  { readonly type: "simulated" } | RealDevice;

/** Only a real machine, scale or sensor shows it, so someone has to look. `npm run decaid:manual` says when. */
interface RealDevice {
  readonly type: "realDevice";
  /** What to do, and what Decaid should answer if it still deviates. */
  readonly steps: string;
  /** The file in Decaid's source that does it, for when there's no device to try it on. */
  readonly source: string;
  readonly last: LastCheck | "never";
}
interface LastCheck {
  /** It only counts for this release. */
  readonly decaid: DecaidVersion;
  /** Whether we saw it happen, or only read that it would. */
  readonly how: "device" | "source";
}

export const simulated: Recheck = { type: "simulated" };
export const realDevice = (check: Omit<RealDevice, "type">): Recheck => ({ type: "realDevice", ...check });

export type Due = Omit<RealDevice, "type"> & { readonly name: string };

/** The checks that nobody has done yet with the Decaid release that we pin. */
export function dueChecks(deviations: Readonly<Record<string, { readonly recheck: Recheck }>>, pinned: string): Due[] {
  return Object.entries(deviations).flatMap(([name, { recheck }]) => {
    if (recheck.type === "simulated") return [];
    const { steps, source, last } = recheck;
    return last !== "never" && last.decaid === pinned ? [] : [{ name, steps, source, last }];
  });
}

export function checklist(due: readonly Due[], { tag, commit }: { readonly tag: string; readonly commit: string }) {
  if (due.length === 0) return `Nothing has to be checked by hand for Decaid ${tag}.`;
  const items = due.map(({ name, steps, source, last }) => {
    const before =
      last === "never" ? "never" : `${last.decaid}, ${last.how === "device" ? "on a device" : "in its source"}`;
    return [
      `- [ ] \`${name}\``,
      `  - On a device: ${steps}`,
      `  - Or in its source: https://github.com/decentespresso/decaid/blob/${commit}/${source}`,
      `  - Last checked: ${before}`,
    ].join("\n");
  });
  return [
    `To check by hand for Decaid ${tag}:`,
    ...items,
    "If it's still so, update `last` in test/mock/faults/deviations.ts. If not, delete the deviation.",
  ].join("\n\n");
}
