import { createSignal, For, Show, untrack } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Typable } from "../components/Typable.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { dayInWords, daysInWords, longDay, nextAt, shortDay } from "../kitchen/wake-ups.ts";
import { createMinutes, timeOnClock } from "../shell/clock.ts";
import { useWakeUps, type ListedWakeUp, type WakeUpForm } from "../shell/wake-ups.ts";
import { WEEKDAYS, type Weekday } from "../station/rest.ts";
import { Form } from "./Form.tsx";
import { Option } from "./Settings.tsx";
import styles from "./WakeUpSheet.module.css";

const TIMES = { min: 0, max: 24 * 60 - 5, step: 5 };
/** In minutes. 0 is no longer than usual. */
const STAYS = [
  { value: "0", name: "As usual" },
  { value: "60", name: "1h" },
  { value: "120", name: "2h" },
  { value: "240", name: "4h" },
  { value: "480", name: "8h" },
] as const;
const FIRST: WakeUpForm = { at: 6 * 60 + 30, days: [1, 2, 3, 4, 5], staysOnFor: 60 };

interface Props {
  /** Left out for a new one. */
  readonly wakeUp: ListedWakeUp | undefined;
  readonly onClose: () => void;
}

export function WakeUpSheet(props: Props) {
  const wakeUps = useWakeUps();
  const now = createMinutes();
  const [form, setForm] = createSignal<WakeUpForm>(
    untrack(() => {
      const { wakeUp } = props;
      if (!wakeUp) return FIRST;
      const { at, days, staysOnFor, onceAt } = wakeUp;
      return { at, days: onceAt ? [] : days, staysOnFor };
    }),
  );
  const change = (part: Partial<WakeUpForm>) => setForm((before) => ({ ...before, ...part }));
  const toggle = (day: Weekday) => {
    const { days } = form();
    change({ days: WEEKDAYS.filter((each) => (each === day ? !days.includes(day) : days.includes(each))) });
  };
  const closing = async (command: ReturnType<typeof wakeUps.save>) => {
    const result = await command;
    if (result.type === "done") props.onClose();
    return result;
  };
  const saving = createCommand(() => untrack(() => closing(wakeUps.save(props.wakeUp?.id, form()))));
  const removing = createCommand(() =>
    untrack(() => (props.wakeUp ? closing(wakeUps.remove(props.wakeUp.id)) : Promise.resolve({ type: "done" }))),
  );
  const isBusy = () => saving.isBusy() || removing.isBusy();
  /** Without any days, it's for once. */
  const when = () => {
    const { at, days } = form();
    if (days.length > 0) return `${daysInWords(days)}. For just once, choose no days.`;
    const next = nextAt(at, WEEKDAYS, now());
    return `Once, ${next ? dayInWords(next, now()) : ""}`;
  };
  return (
    <Sheet
      title={props.wakeUp ? "Wake-up time" : "Add a wake-up time"}
      onClose={() => props.onClose()}
      actions={
        <>
          <Show when={saving.problem() ?? removing.problem()}>
            {(problem) => (
              <span class={styles.problem} role="alert">
                {problem()}
              </span>
            )}
          </Show>
          <Show when={props.wakeUp}>
            <Pill isDisabled={isBusy()} onPress={removing.run}>
              Remove
            </Pill>
          </Show>
          <Pill isMain isDisabled={isBusy()} onPress={saving.run}>
            Save
          </Pill>
        </>
      }
    >
      <Form>
        <Stepper label="Time" value={form().at} unit="none" range={TIMES} isLarge onChange={(at) => change({ at })}>
          <Typable
            label="Time"
            value={form().at}
            range={TIMES}
            typedAs="timeOfDay"
            size={40}
            onChange={(at) => change({ at })}
          >
            <b class={styles.time}>{timeOnClock(form().at)}</b>
          </Typable>
        </Stepper>
        <div class={styles.days} role="group" aria-label="Days">
          <For each={WEEKDAYS}>
            {(day) => (
              <button
                type="button"
                aria-label={longDay(day)}
                aria-pressed={form().days.includes(day) ? "true" : "false"}
                onClick={() => toggle(day)}
              >
                {shortDay(day)}
              </button>
            )}
          </For>
        </div>
        <p class={styles.when} role="status">
          {when()}
        </p>
        <Option name="Stays on for" about="Then it sleeps as usual">
          <Segments
            label="Stays on for"
            choices={STAYS}
            chosen={STAYS.find(({ value }) => Number(value) === (form().staysOnFor ?? 0))?.value}
            onChoose={(value) => change({ staysOnFor: Number(value) || undefined })}
          />
        </Option>
      </Form>
    </Sheet>
  );
}
