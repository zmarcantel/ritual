import { createMemo, Match, Show, Switch as Either } from "solid-js";
import { Dial } from "../components/Dial.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { EXTRA_TIMES, extraTime, STEAM_FLOWS, STEAM_TEMPERATURES, STEAM_TIMES, stopsAt } from "../kitchen/steaming.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { useStation } from "../station/context.ts";
import { Dials } from "./Dials.tsx";
import { Frame } from "./Frame.tsx";
import styles from "./SteamTab.module.css";
import { Steaming } from "./Steaming.tsx";
import { WhatsNext } from "./WhatsNext.tsx";

/** Only steam, with everything about it on one page. */
export function SteamTab() {
  const station = useStation();
  const { steam, steamOptions } = useKitchen();
  /** While it steams, and while it purges the wand after that. */
  const run = createMemo(() => {
    const { latest } = station.runs;
    return latest?.what === "steam" && latest.phase !== "over" ? latest : undefined;
  });
  return (
    <Either fallback={<Settings />}>
      <Match when={run()}>
        {(now) => (
          <Steaming run={now()} target={steam.now.seconds} end={stopsAt(steam.now.seconds, steamOptions.now)} />
        )}
      </Match>
    </Either>
  );
}

function Settings() {
  const { steam, steamOptions } = useKitchen();
  const set = (change: Partial<typeof steam.now>) => steam.change((now) => ({ ...now, ...change }));
  const extra = () => extraTime(steam.now.seconds, steamOptions.now);
  return (
    <Frame top={<h1 class={styles.title}>Steam</h1>} next={<WhatsNext what="steam" />}>
      <Dials>
        <Dial
          label="Time"
          size={206}
          value={steam.now.seconds}
          unit="s"
          range={STEAM_TIMES}
          extra={steamOptions.now.stopsItself ? extra() : undefined}
          onChange={(seconds) => set({ seconds })}
        />
        <Dial
          label="Flow"
          size={206}
          value={steam.now.flow}
          unit="ml/s"
          range={STEAM_FLOWS}
          onChange={(flow) => set({ flow })}
        />
        <Dial
          label="Steam"
          size={206}
          value={steam.now.temperature}
          unit="°"
          range={STEAM_TEMPERATURES}
          onChange={(temperature) => set({ temperature })}
        />
      </Dials>
      <div class={styles.stopping}>
        <Switch
          label="Stop automatically"
          isOn={steamOptions.now.stopsItself}
          onChange={(stopsItself) => steamOptions.change((now) => ({ ...now, stopsItself }))}
        />
        <Show when={steamOptions.now.stopsItself}>
          <span class={styles.extra}>Extra time</span>
          <Stepper
            label="Extra time"
            value={extra()}
            unit="s"
            range={EXTRA_TIMES}
            showsValue
            onChange={(value) => steamOptions.change((now) => ({ ...now, extraPart: value / steam.now.seconds }))}
          />
        </Show>
      </div>
    </Frame>
  );
}
