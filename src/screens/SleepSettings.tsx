import { createSignal, For, onSettled, Show } from "solid-js";
import { describeResult } from "../components/command.ts";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { createDraft } from "../drink/draft.ts";
import { dayInWords, daysInWords, durationInWords } from "../kitchen/wake-ups.ts";
import { createMinutes, timeOnClock } from "../shell/clock.ts";
import { useWakeUps, type ListedWakeUp } from "../shell/wake-ups.ts";
import { useStation } from "../station/context.ts";
import type { CommandResult } from "../station/command.ts";
import { createOptionsDraft, OptionTime } from "./DecaidOption.tsx";
import { Option } from "./Settings.tsx";
import styles from "./SleepSettings.module.css";
import { WakeUpSheet } from "./WakeUpSheet.tsx";

/** Decaid's own limits, in minutes. 0 is never. */
const SLEEPS_AFTER = { min: 0, max: 240, step: 5 };

export function SleepSettings(props: { readonly startsAtNight: boolean }) {
  let night!: HTMLElement;
  onSettled(() => {
    if (props.startsAtNight) night.scrollIntoView({ block: "nearest" });
  });
  const { rest } = useStation();
  const wakeUps = useWakeUps();
  const now = createMinutes();
  /** Which one is being changed, or a new one. */
  const [open, setOpen] = createSignal<{ readonly wakeUp: ListedWakeUp | undefined }>();
  const draft = createDraft<{ minutes: number }>(async ({ minutes }) =>
    minutes === undefined ? { type: "done" } : rest.sleepAfter(minutes),
  );
  const options = createOptionsDraft();
  const [problem, setProblem] = createSignal<string>();
  const turn = async (wakeUp: ListedWakeUp, isOn: boolean): Promise<void> => {
    const result: CommandResult = await wakeUps.turn(wakeUp.id, isOn);
    setProblem(describeResult(result));
  };
  const about = (wakeUp: ListedWakeUp) =>
    wakeUp.onceAt ? `Once${wakeUp.isOn ? `, ${dayInWords(wakeUp.onceAt, now())}` : ""}` : daysInWords(wakeUp.days);
  return (
    <>
      <Part title="Wake">
        <For
          each={wakeUps.all ?? []}
          keyed={({ id }) => id}
          fallback={<p class={styles.note}>The machine can be warm before you are up.</p>}
        >
          {(wakeUp) => (
            <div class={styles.wakeUp} data-off={!wakeUp().isOn}>
              <button type="button" onClick={() => setOpen({ wakeUp: wakeUp() })}>
                <b>{timeOnClock(wakeUp().at)}</b>
                <span>
                  {about(wakeUp())}
                  <small>{stays(wakeUp())}</small>
                </span>
              </button>
              <Switch
                label={`Wake at ${timeOnClock(wakeUp().at)}`}
                hidesLabel
                isOn={wakeUp().isOn}
                onChange={(isOn) => void turn(wakeUp(), isOn)}
              />
            </div>
          )}
        </For>
        <div class={styles.add}>
          <Pill onPress={() => setOpen({ wakeUp: undefined })}>Add a wake-up time</Pill>
          <Show when={problem() ?? draft.problem}>{(text) => <span role="alert">{text()}</span>}</Show>
        </div>
      </Part>
      <Part title="Sleep">
        <Show when={rest.sleepsAfter !== undefined}>
          <Option name="Sleep after" about="When nobody has touched it or made anything">
            <Stepper
              label="Sleep after"
              value={draft.shown.minutes ?? rest.sleepsAfter ?? 0}
              kind="none"
              write={(minutes) => (minutes === 0 ? "Never" : `${minutes}min`)}
              range={SLEEPS_AFTER}
              showsValue
              onChange={(minutes) => draft.change({ minutes })}
            />
          </Option>
        </Show>
        <p class={styles.note}>Leave Decaid open and the tablet plugged in, or nothing wakes the machine.</p>
      </Part>
      <Part title="Night" ref={(element) => (night = element)}>
        <OptionTime
          draft={options}
          of="bedtime"
          name="Bedtime"
          about="The screensaver goes darker, and charging can pause"
          write={timeOnClock}
        />
        <OptionTime draft={options} of="morning" name="Morning" write={timeOnClock} />
      </Part>
      <Show when={open()}>{(it) => <WakeUpSheet wakeUp={it().wakeUp} onClose={() => setOpen(undefined)} />}</Show>
    </>
  );
}

const stays = ({ staysOnFor }: ListedWakeUp) => (staysOnFor ? `Stays on for ${durationInWords(staysOnFor)}` : "");
