import { Match, Show, Switch } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Figure } from "../components/Figure.tsx";
import { liveNumber, written } from "../components/quantity.ts";
import { Ring } from "../components/Ring.tsx";
import type { DoseFit } from "../drink/dose.ts";
import { showsWeight } from "../shell/weight-on-page.ts";
import { useStation } from "../station/context.ts";
import { isTakenOff, RingZero } from "./RingZero.tsx";
import styles from "./WeighingRing.module.css";

interface Props {
  /** What's being weighed, such as "Dose". */
  readonly label: string;
  /** In grams. */
  readonly target: number;
  /** When something above it needs room. */
  readonly isSmall?: boolean;
  /** Colors the ring by how close it is to the target. Without it, it always has the color of the step. */
  readonly fit?: (weight: number, target: number) => DoseFit;
}

/** What's on the scale now, on its way to a target, and Zero. */
export function WeighingRing(props: Props) {
  const station = useStation();
  const weight = () => station.scale?.readings?.weight;
  const size = () => (props.isSmall ? 144 : 190);
  showsWeight(() => !isTakenOff(weight()));
  const zero = createCommand(async () => (await station.scale?.tare()) ?? { type: "unreachable" });
  return (
    <div class={styles.weighing} data-small={props.isSmall} data-fit={props.fit?.(weight() ?? 0, props.target)}>
      <div class={styles.label}>{props.label}</div>
      <Ring
        size={size()}
        part={Math.max(0, (weight() ?? 0) / props.target)}
        below={
          weight() === undefined || isTakenOff(weight())
            ? undefined
            : `of ${written({ value: props.target, unit: "g" })}`
        }
      >
        <Switch fallback={<Figure number={liveNumber(weight() ?? 0)} unit="g" size={props.isSmall ? 38 : 52} />}>
          <Match when={weight() === undefined}>
            <span class={styles.unavailable}>Unavailable</span>
          </Match>
          <Match when={isTakenOff(weight())}>
            <RingZero ring={size()} isBusy={zero.isBusy()} onPress={zero.run} />
          </Match>
        </Switch>
      </Ring>
      <button
        type="button"
        class={styles.zero}
        data-hidden={isTakenOff(weight())}
        disabled={weight() === undefined || zero.isBusy()}
        onClick={zero.run}
      >
        Zero
      </button>
      <Show when={zero.problem()}>
        {(problem) => (
          <span role="alert" class={styles.problem}>
            {problem()}
          </span>
        )}
      </Show>
    </div>
  );
}
