import { createMemo, Match, Switch } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import type { Range } from "../components/range.ts";
import { createDraft } from "../drink/draft.ts";
import { useStation } from "../station/context.ts";
import type { FlushSettings } from "../station/machine-messages.ts";
import type { Run } from "../station/runs.ts";
import styles from "./CleanTab.module.css";
import { Dials } from "./Dials.tsx";
import { Frame } from "./Frame.tsx";
import { Running } from "./Running.tsx";
import { WhatsNext } from "./WhatsNext.tsx";

const TIMES: Range = { min: 2, max: 30, step: 1 };
const FLOWS: Range = { min: 2, max: 10, step: 0.5 };
const TEMPERATURES: Range = { min: 60, max: 95, step: 1 };

/** Rinses the group head. */
export function CleanTab() {
  const station = useStation();
  const draft = createDraft<FlushSettings>(
    async (flush) => (await station.machine?.changeSettings({ flush })) ?? { type: "unreachable" },
  );
  /** As Decaid has it, because every skin flushes the same. */
  const flush = createMemo(() => {
    const known = station.machine?.settings?.flush;
    return known && { ...known, ...draft.shown };
  });
  const run = createMemo(() => {
    const { latest } = station.runs;
    return latest?.what === "flush" && latest.phase !== "over" ? latest : undefined;
  });
  return (
    <Switch fallback={<Frame next={<WhatsNext what="flush" />} />}>
      <Match when={run() && flush() ? { run: run()!, flush: flush()! } : undefined}>
        {(now) => <Flushing run={now().run} flush={now().flush} />}
      </Match>
      <Match when={flush()}>
        {(now) => (
          <Frame next={<WhatsNext what="flush" />} top={<h1 class={styles.title}>Flush</h1>}>
            <p class={styles.problem} role="alert">
              {draft.problem}
            </p>
            <Dials>
              <Dial
                label="Time"
                size={206}
                value={now().seconds}
                unit="s"
                range={TIMES}
                onChange={(seconds) => draft.change({ seconds })}
              />
              <Dial
                label="Flow"
                size={206}
                value={now().flow}
                unit="ml/s"
                range={FLOWS}
                onChange={(flow) => draft.change({ flow })}
              />
              <Dial
                label="Temperature"
                size={206}
                value={now().temperature}
                unit="°"
                range={TEMPERATURES}
                onChange={(temperature) => draft.change({ temperature })}
              />
            </Dials>
          </Frame>
        )}
      </Match>
    </Switch>
  );
}

function Flushing(props: { readonly run: Run; readonly flush: FlushSettings }) {
  return (
    <Running
      number={String(Math.floor(props.run.seconds))}
      unit="s"
      below={`of ${props.flush.seconds}s`}
      part={props.run.seconds / props.flush.seconds}
      facts={[
        { label: "Water", value: props.flush.temperature, unit: "°" },
        { label: "Flow", value: props.flush.flow, unit: "ml/s" },
      ]}
    />
  );
}
