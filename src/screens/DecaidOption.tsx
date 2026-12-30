import { createSignal, Show } from "solid-js";
import type { Range } from "../components/range.ts";
import { Segments } from "../components/Segments.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import type { WheelKind } from "../components/wheel-parts.ts";
import { createDraft } from "../drink/draft.ts";
import { useStation } from "../station/context.ts";
import type { Options } from "../station/options.ts";
import styles from "./DecaidOption.module.css";
import { Option } from "./Settings.tsx";

/** What a page changes of Decaid's settings. It shows at once, and goes back if Decaid doesn't take it. */
export interface OptionsDraft {
  readonly now: Partial<Options>;
  change(part: Partial<Options>): void;
  /** What went wrong with this one, if it was the last to be changed. */
  problemOf(name: keyof Options): string | undefined;
}

export function createOptionsDraft(): OptionsDraft {
  const { options } = useStation();
  const draft = createDraft<Options>((changes) => options.change(changes));
  const [last, setLast] = createSignal<readonly string[]>([]);
  return {
    get now() {
      return { ...options.now, ...draft.shown };
    },
    change(part) {
      setLast(Object.keys(part));
      draft.change(part);
    },
    problemOf: (name) => (last().includes(name) ? draft.problem : undefined),
  };
}

/** The settings with this kind of value. */
type NamesOf<T> = { [Name in keyof Options]: Options[Name] extends T ? Name : never }[keyof Options];

interface Props<Name extends keyof Options> {
  readonly draft: OptionsDraft;
  readonly of: Name;
  readonly name: string;
}

/** Each of these isn't there if Decaid doesn't have the setting. */
export function OptionSwitch(props: Props<NamesOf<boolean>> & { readonly about: string }) {
  return (
    <Show when={props.draft.now[props.of] !== undefined}>
      <Option name={props.name} about={props.draft.problemOf(props.of) ?? props.about}>
        <Switch
          label={props.name}
          hidesLabel
          isOn={props.draft.now[props.of] === true}
          onChange={(isOn) => props.draft.change({ [props.of]: isOn })}
        />
      </Option>
    </Show>
  );
}

/** The buttons go by a quarter of an hour, and the wheels by 5 minutes. */
const TIMES: Range = { min: 0, max: 24 * 60 - 5, step: 15 };
export function OptionTime(
  props: Props<"bedtime" | "morning"> & { readonly about?: string; readonly write: (minutes: number) => string },
) {
  return (
    <Show when={props.draft.now[props.of] !== undefined}>
      <Option name={props.name} about={props.draft.problemOf(props.of) ?? props.about ?? ""}>
        <div class={styles.time}>
          <Stepper
            label={props.name}
            value={props.draft.now[props.of] ?? 0}
            kind="none"
            write={props.write}
            wheels={"timeOfDay" satisfies WheelKind}
            range={TIMES}
            showsValue
            onChange={(at) => props.draft.change({ [props.of]: at })}
          />
        </div>
      </Option>
    </Show>
  );
}

const AHEAD: Range = { min: 0, max: 5, step: 0.1 };
/** How long before the target Decaid stops, by how fast it gets heavier. */
export function PredictiveStop(props: {
  readonly draft: OptionsDraft;
  readonly of: "shotAhead" | "waterAhead";
  readonly what: "coffee" | "water";
}) {
  const about = () =>
    props.draft.now[props.of] === 0
      ? "Stops when the scale reaches the target. Higher stops earlier."
      : `Stops early for ${props.what} that's still falling. Higher stops earlier, lower stops later.`;
  return (
    <Show when={props.draft.now[props.of] !== undefined}>
      <Option name="Predictive stop" about={props.draft.problemOf(props.of) ?? about()}>
        <Stepper
          label="Predictive stop"
          value={props.draft.now[props.of] ?? 0}
          kind="s"
          range={AHEAD}
          showsValue
          onChange={(seconds) => props.draft.change({ [props.of]: seconds })}
        />
      </Option>
    </Show>
  );
}

export function OptionChoice<Name extends "scaleAsleep" | "charging">(
  props: Props<Name> & {
    readonly about: string;
    readonly choices: readonly { readonly value: Options[Name]; readonly name: string }[];
    /** When there are too many to fit beside the words. */
    readonly isBelow?: boolean;
  },
) {
  const choices = () => (
    <Segments
      label={props.name}
      choices={props.choices}
      chosen={props.draft.now[props.of]}
      onChoose={(value) => props.draft.change({ [props.of]: value } as Partial<Options>)}
    />
  );
  return (
    <Show when={props.draft.now[props.of] !== undefined}>
      <Option name={props.name} about={props.draft.problemOf(props.of) ?? props.about}>
        <Show when={!props.isBelow}>{choices()}</Show>
      </Option>
      <Show when={props.isBelow}>
        <div class={styles.below}>{choices()}</div>
      </Show>
    </Show>
  );
}
