import { createEffect, createMemo, onSettled, Show, untrack } from "solid-js";
import { useUnits } from "../../components/units.ts";
import { dayNumber, insightFor, insightsOf, withShown } from "../../kitchen/insights.ts";
import { useKitchen } from "../../kitchen/kitchen.ts";
import { withNamesNow } from "../../drink/naming.ts";
import { useShelf } from "../../drink/shelf.ts";
import { useStation } from "../../station/context.ts";
import { timeOnClock } from "../clock.ts";
import { Lined } from "./Lined.tsx";

/** One fact a day from somebody's own shots. */
export function InsightWidget(props: { readonly now: Date }) {
  const station = useStation();
  const { insights } = useKitchen();
  const units = useUnits();
  const shelf = useShelf();
  onSettled(() => void station.history.askAll());
  const day = createMemo(() => dayNumber(props.now.getTime()));
  const insight = createMemo(() => {
    const { all } = station.history;
    // Not before Decaid has said what was shown, or it would be another one for a moment.
    if (!all || !station.store.all) return undefined;
    const now = untrack(() => props.now.getTime());
    return insightFor(
      insightsOf(withNamesNow(all, shelf.naming), { units, clock: timeOnClock, now }),
      insights.now,
      day(),
    );
  });
  createEffect(
    () => ({ now: insight(), day: day() }),
    ({ now, day }) => {
      if (!now) return;
      const before = untrack(() => insights.now);
      if (before.day !== day || before.now !== now.id) insights.change((notes) => withShown(notes, now, day));
    },
  );
  return (
    <Show
      when={insight()}
      fallback={
        <Show when={station.history.all}>
          <Lined number="Soon" lines={["Insights", "after a few more shots"]} />
        </Show>
      }
    >
      {(now) => <Lined number={now().number} lines={[now().what, now().more]} />}
    </Show>
  );
}
