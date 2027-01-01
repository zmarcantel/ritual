import { Show } from "solid-js";
import { AIS, type AiId, type ModelId } from "../bag/ais.ts";
import type { HowKept } from "../bag/key-safe.ts";
import { useReader } from "../bag/reader.ts";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Option } from "./Settings.tsx";

const WHERE: Readonly<Record<HowKept, string>> = {
  locked: "Locked on this tablet",
  hidden: "Hidden on this tablet",
  forgotten: "This tablet can't keep it, so it's gone when Ritual closes",
};

/** What can be changed about the connected AI. It's in the settings, and where a bag is scanned. */
export function ConnectedAi(props: { readonly onDisconnected?: () => void }) {
  const reader = useReader();
  async function disconnect(): Promise<void> {
    await reader.disconnect();
    props.onDisconnected?.();
  }
  const cheapest = (ai: AiId) => AIS[ai].models[0].name;
  return (
    <Show when={reader.connected}>
      {(connected) => (
        <>
          <Option name="Model" about={`Always the newest. ${cheapest(connected().ai)} costs the least.`}>
            <Segments<ModelId>
              label="Model"
              choices={AIS[connected().ai].models}
              chosen={connected().model}
              onChoose={(model) => reader.choose(model)}
            />
          </Option>
          <Option
            name="Key"
            about={`${WHERE[connected().how]}. To end it for good, delete it at ${AIS[connected().ai].maker} too.`}
          >
            <Pill onPress={() => void disconnect()}>Disconnect</Pill>
          </Option>
        </>
      )}
    </Show>
  );
}
