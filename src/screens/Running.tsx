import { For } from "solid-js";
import type { ParentProps } from "solid-js";
import { Figure } from "../components/Figure.tsx";
import { settledNumber, type Quantity } from "../components/quantity.ts";
import { TimerRing } from "../components/TimerRing.tsx";
import type { Tone } from "../theme/tone.ts";
import { Frame } from "./Frame.tsx";
import styles from "./Running.module.css";

interface Props {
  readonly tone?: Tone;
  readonly top?: ParentProps["children"];
  /** What's counted: seconds of a flush, or water in a mug. */
  readonly number: string;
  readonly unit: Quantity["unit"];
  readonly below: string;
  readonly part: number;
  /** What it runs at, beside the ring. */
  readonly facts: readonly (Quantity & { readonly label: string })[];
}

/** Water that's running by itself, with nothing to do but wait or stop it. */
export function Running(props: Props) {
  return (
    <Frame tone={props.tone} top={props.top}>
      <div class={styles.running}>
        <TimerRing size={300} number={props.number} unit={props.unit} below={props.below} part={props.part} />
        <dl class={styles.facts}>
          <For each={props.facts} keyed={({ label }) => label}>
            {(fact) => (
              <>
                <dt>{fact().label}</dt>
                <dd>
                  <Figure number={settledNumber(fact().value)} unit={fact().unit} size={34} />
                </dd>
              </>
            )}
          </For>
        </dl>
      </div>
    </Frame>
  );
}
