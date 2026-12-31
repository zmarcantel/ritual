import { Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { useCleaning, type CleaningJob } from "../drink/cleaning.ts";
import { daysBetween } from "../kitchen/days.ts";
import { REMIND_EVERY } from "../kitchen/upkeep.ts";
import styles from "./RemindMe.module.css";

const inWords = (days: number) => (days === 0 ? "Never" : days === 1 ? "Every day" : `Every ${days} days`);

/** How often a cleaning is due. The screensaver says so, in its widget or as a line. */
export function RemindMe(props: { readonly job: CleaningJob }) {
  const cleaning = useCleaning();
  const reminder = () => props.job.reminder;
  const change = (every: number, countsWaterOnly: boolean) =>
    cleaning.remind(props.job.title, every === 0 ? undefined : { every, countsWaterOnly });
  const isDoneToday = () => {
    const { countedFrom } = props.job;
    return countedFrom !== undefined && daysBetween(countedFrom, Date.now()) === 0;
  };
  return (
    <div class={styles.remind}>
      <div class={styles.often}>
        <b>Remind me</b>
        <Stepper
          label="Remind me"
          value={reminder()?.every ?? 0}
          kind="none"
          write={inWords}
          range={REMIND_EVERY}
          showsValue
          onChange={(every) => change(every, reminder()?.countsWaterOnly ?? false)}
        />
      </div>
      <Pill isDisabled={isDoneToday()} onPress={() => cleaning.markDone(props.job.title)}>
        {isDoneToday() ? "Done today" : "Mark as done"}
      </Pill>
      <div class={styles.counts}>
        <Show when={reminder()}>
          {(now) => (
            <Switch
              label="Only detergent counts"
              isOn={!now().countsWaterOnly}
              onChange={(isOn) => change(now().every, !isOn)}
            />
          )}
        </Show>
      </div>
    </div>
  );
}
