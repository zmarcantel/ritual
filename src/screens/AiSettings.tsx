import { createSignal, Show } from "solid-js";
import { AIS } from "../bag/ais.ts";
import { useReader } from "../bag/reader.ts";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { BagScanningSettings } from "./BagScanningSettings.tsx";
import { ConnectAi } from "./ConnectAi.tsx";
import { ConnectedAi } from "./ConnectedAi.tsx";
import { Option } from "./Settings.tsx";

/** Connects an AI or disconnects it, without a bag to scan. */
export function AiSettings() {
  const reader = useReader();
  const [isConnecting, setIsConnecting] = createSignal(false);
  return (
    <>
      <Show
        when={reader.connected?.ai}
        fallback={
          <Part title="Nothing is connected">
            <Option name="Connect an AI" about="Claude, ChatGPT, or Google, with your own key">
              <Pill onPress={() => setIsConnecting(true)}>Set up</Pill>
            </Option>
          </Part>
        }
      >
        {(ai) => (
          <Part title={`${AIS[ai()].name} is connected`}>
            <ConnectedAi />
          </Part>
        )}
      </Show>
      <Show
        when={reader.connected}
        fallback={
          <Part title="What it does">
            <Option name="Scan bags" about="Take a photo of a bag, and the coffee is filled in" />
          </Part>
        }
      >
        <BagScanningSettings />
      </Show>
      <Show when={isConnecting()}>
        <ConnectAi done="Done" onClose={() => setIsConnecting(false)} />
      </Show>
    </>
  );
}
