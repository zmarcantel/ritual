import { createEffect, createMemo, createSignal } from "solid-js";
import { Band } from "../components/Band.tsx";
import { useUnits } from "../components/units.ts";
import { doseFilled, doseFit, doseSpilled } from "../drink/dose.ts";
import { showsWeight } from "../shell/weight-on-page.ts";
import { useStation } from "../station/context.ts";

interface Props {
  /** In grams. */
  readonly target: number;
  /** How far from it is still right, in g. */
  readonly near?: number;
  readonly width: number;
  /** While there's a strip above it. */
  readonly isLower?: boolean | undefined;
}

const HEIGHT = 140;
const LOWER = 84;
/** Less than this is a scale that isn't quite at 0, in g. */
const NOTHING = 0.3;
/** Before the band says that it's right. Otherwise it would turn green in passing. */
const SETTLED_MS = 400;

/** What's on the scale now, on its way to the dose. The scale has its own button to zero it, so there's none here. */
export function DoseBand(props: Props) {
  const station = useStation();
  const units = useUnits();
  const weight = () => station.scale?.readings?.weight;
  /** Below 0, a zeroed cup was taken off, and that number helps nobody. The top bar has it. */
  const onScale = () => Math.max(0, weight() ?? 0);
  showsWeight(() => (weight() ?? -1) > -NOTHING);
  const fit = createMemo(() => doseFit(onScale(), props.target, props.near));
  const [isSettled, setIsSettled] = createSignal(false);
  createEffect(fit, (now) => {
    setIsSettled(false);
    if (now !== "right") return;
    const timer = setTimeout(() => setIsSettled(true), SETTLED_MS);
    return () => clearTimeout(timer);
  });
  const below = () => {
    if (weight() === undefined) return undefined;
    if (onScale() < NOTHING) return "Cup on the scale, then Zero";
    const written = (grams: number) => units.written("weight", grams);
    switch (fit()) {
      case "somethingElse":
        return "Zero the scale with the cup on it";
      case "over":
        return `${written(onScale() - props.target)} over`;
      case "right":
        return "On target";
      case "filling":
        return `${written(props.target - onScale())} to go`;
    }
  };
  const isBeans = () => fit() !== "somethingElse";
  return (
    <Band
      filling="beans"
      width={props.width}
      height={props.isLower ? LOWER : HEIGHT}
      number={weight() === undefined ? units.number("weight", props.target) : units.live("weight", onScale())}
      kind="weight"
      below={below()}
      part={isBeans() ? doseFilled(onScale(), props.target) : 0}
      over={fit() === "over" ? doseSpilled(onScale(), props.target) : 0}
      state={fit() === "right" && isSettled() ? "right" : "filling"}
    />
  );
}
