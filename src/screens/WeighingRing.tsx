import { Match, Show, Switch } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Figure } from "../components/Figure.tsx";
import { liveNumber, written } from "../components/quantity.ts";
import { Ring } from "../components/Ring.tsx";
import { showsWeight } from "../shell/weight-on-page.ts";
import { useStation } from "../station/context.ts";
import styles from "./WeighingRing.module.css";

interface Props {
  /** What's being weighed, such as "Dose". */
  readonly label: string;
  /** In grams. */
  readonly target: number;
  /** When something above it needs room. */
  readonly isSmall?: boolean;
}

/** Further below 0 than this, in g, something was taken off, such as the cup with the beans. Closer is a scale that drifts. */
const TAKEN_OFF = 2;

/** What's on the scale now, on its way to a target, and Zero. */
export function WeighingRing(props: Props) {
  const station = useStation();
  const weight = () => station.scale?.readings?.weight;
  /** A number below 0 helps nobody here. The top bar has it then. */
  const isTakenOff = () => (weight() ?? 0) < -TAKEN_OFF;
  showsWeight(() => !isTakenOff());
  const zero = createCommand(async () => (await station.scale?.tare()) ?? { type: "unreachable" });
  return (
    <div class={styles.weighing} data-small={props.isSmall}>
      <div class={styles.label}>{props.label}</div>
      <Ring
        size={props.isSmall ? 144 : 190}
        part={Math.max(0, (weight() ?? 0) / props.target)}
        below={weight() === undefined || isTakenOff() ? undefined : `of ${written({ value: props.target, unit: "g" })}`}
      >
        <Switch fallback={<Figure number={liveNumber(weight() ?? 0)} unit="g" size={props.isSmall ? 38 : 52} />}>
          <Match when={weight() === undefined}>
            <span class={styles.unavailable}>Unavailable</span>
          </Match>
          <Match when={isTakenOff()}>
            <button type="button" class={styles.wholeZero} disabled={zero.isBusy()} onClick={zero.run}>
              Zero
            </button>
          </Match>
        </Switch>
      </Ring>
      <button
        type="button"
        class={styles.zero}
        data-hidden={isTakenOff()}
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
