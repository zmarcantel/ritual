import { createSignal, For, Show } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { version } from "../public/skin-manifest.json";
import { useStation } from "../station/context.ts";
import type { FirmwareUpdate } from "../station/machine.ts";
import { BatterySettings } from "./BatterySettings.tsx";
import styles from "./SystemSettings.module.css";
import { createOptionsDraft, OptionSwitch } from "./DecaidOption.tsx";
import { Option } from "./Settings.tsx";

/** The tablet, the machine and Decaid. What's only looked up is last. */
export function SystemSettings() {
  const station = useStation();
  const draft = createOptionsDraft();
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
    <>
      <Part title="Updates">
        <OptionSwitch
          draft={draft}
          of="updatesItself"
          name="Update automatically"
          about="Decaid, skins, and plugins. Firmware is only looked for."
        />
        <Show when={station.machine?.update}>{(update) => <Firmware update={update()} />}</Show>
      </Part>
      <BatterySettings />
      <Part title="About">
        <For each={facts()} keyed={({ name }) => name}>
          {(fact) => (
            <Option name={fact().name}>
              <span class={styles.fact}>{fact().value}</span>
            </Option>
          )}
        </For>
      </Part>
    </>
  );
}

/** Only Decaid's own screens can install it, and it's better so: a machine that loses its firmware makes nothing at all. */
function Firmware(props: { readonly update: FirmwareUpdate }) {
  const station = useStation();
  const [isOpen, setIsOpen] = createSignal(false);
  const now = () => station.machine?.info?.firmware;
  const title = () => `Firmware ${props.update.version} is out`;
  return (
    <div class={styles.firmware}>
      <Icon name="about" size={26} />
      <span>
        <b>{title()}</b>
        <small>
          <Show when={now()}>{(version) => <>You have {version()}. </>}</Show>
          It's installed from Decaid's own screens.
        </small>
      </span>
      <Pill onPress={() => setIsOpen(true)}>How to install</Pill>
      <Show when={isOpen()}>
        <Sheet title={title()} onClose={() => setIsOpen(false)}>
          <Show when={props.update.notes}>{(notes) => <p>{notes()}</p>}</Show>
          <ol class={styles.steps}>
            <li>Leave Ritual, and open Decaid's settings.</li>
            <li>Choose Advanced, then Debug view.</li>
            <li>Choose your machine, then Check stable firmware.</li>
          </ol>
          <p>Leave the machine on until it's done.</p>
        </Sheet>
      </Show>
    </div>
  );
}
