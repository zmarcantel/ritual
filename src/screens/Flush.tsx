import { createMemo, Show, type ParentProps } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import type { Range } from "../components/range.ts";
import { createDraft } from "../drink/draft.ts";
import { useStation } from "../station/context.ts";
import type { FlushSettings } from "../station/machine-messages.ts";
import styles from "./Flush.module.css";
import { Dials } from "./Dials.tsx";
import { Frame } from "./Frame.tsx";
import { Running } from "./Running.tsx";
import { WhatsNext } from "./WhatsNext.tsx";

const TIMES: Range = { min: 2, max: 30, step: 1 };
const FLOWS: Range = { min: 2, max: 10, step: 0.5 };
const TEMPERATURES: Range = { min: 60, max: 95, step: 1 };

/** Rinses the group head. */
export function Flush(props: { readonly top: ParentProps["children"] }) {
  const station = useStation();
  const draft = createDraft<FlushSettings>(
    async (flush) => (await station.machine?.changeSettings({ flush })) ?? { type: "unreachable" },
  );
  /** As Decaid has it, because every skin flushes the same. */
  const flush = createMemo(() => {
    const known = station.machine?.settings?.flush;
    return known && { ...known, ...draft.shown };
  });
  return (
    <Frame next={<WhatsNext what="flush" />} top={props.top}>
      <Show when={flush()}>
        {(now) => (
          <>
            <p class={styles.problem} role="alert">
              {draft.problem}
            </p>
            <Dials>
              <Dial
                label="Time"
                size={206}
                value={now().seconds}
                kind="s"
                range={TIMES}
                onChange={(seconds) => draft.change({ seconds })}
              />
              <Dial
                label="Flow"
                size={206}
                value={now().flow}
                kind="ml/s"
                range={FLOWS}
                onChange={(flow) => draft.change({ flow })}
              />
              <Dial
                label="Temperature"
                size={206}
                value={now().temperature}
                kind="temperature"
                range={TEMPERATURES}
                onChange={(temperature) => draft.change({ temperature })}
              />
            </Dials>
          </>
        )}
      </Show>
    </Frame>
  );
}

export function Flushing() {
  const station = useStation();
  const flush = () => station.machine?.settings?.flush;
  const seconds = () => station.runs.latest?.seconds ?? 0;
  return (
    <Running
      number={String(Math.floor(seconds()))}
      kind="s"
      below={flush() ? `of ${flush()!.seconds}s` : ""}
      part={seconds() / (flush()?.seconds ?? Infinity)}
      facts={
        flush()
          ? [
              { label: "Water", value: flush()!.temperature, kind: "temperature" },
              { label: "Flow", value: flush()!.flow, kind: "ml/s" },
            ]
          : []
      }
    />
  );
}
