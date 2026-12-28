import { For } from "solid-js";
import { version } from "../public/skin-manifest.json";
import { useStation } from "../station/context.ts";
import styles from "./AboutSettings.module.css";
import { Option } from "./Settings.tsx";

/** What somebody is asked for when they ask for help. */
export function AboutSettings() {
  const station = useStation();
  const facts = () =>
    [
      { name: "Ritual", value: version },
      { name: "Decaid", value: station.decaid?.version },
      { name: "Machine", value: station.machine?.info?.model },
      { name: "Firmware", value: station.machine?.info?.firmware },
      { name: "Serial number", value: station.machine?.info?.serialNumber },
      { name: "This tablet", value: station.decaid?.address },
    ].filter(({ value }) => value);
  return (
    <For each={facts()} keyed={({ name }) => name}>
      {(fact) => (
        <Option name={fact().name}>
          <span class={styles.fact}>{fact().value}</span>
        </Option>
      )}
    </For>
  );
}
