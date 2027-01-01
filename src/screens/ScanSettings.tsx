import { createSignal, Show } from "solid-js";
import { AIS } from "../bag/ais.ts";
import { useReader } from "../bag/reader.ts";
import { Part } from "../components/Part.tsx";
import { Pill } from "../components/Pill.tsx";
import { ConnectAi } from "./ConnectAi.tsx";
import { ConnectedAi } from "./ConnectedAi.tsx";
import { Option } from "./Settings.tsx";

/** Connects an AI that reads bags, or disconnects it, without a bag to scan. */
export function ScanSettings() {
  const reader = useReader();
  const [isConnecting, setIsConnecting] = createSignal(false);
  return (
    <>
      <Show
        when={reader.connected?.ai}
        fallback={
          <Option name="Automatic scanning" about="Connect an AI once, and this tablet's camera does the rest">
            <Pill onPress={() => setIsConnecting(true)}>Set up</Pill>
          </Option>
        }
      >
        {(ai) => (
          <Part title={`${AIS[ai()].name} is connected`}>
            <ConnectedAi />
          </Part>
        )}
      </Show>
      <Show when={isConnecting()}>
        <ConnectAi done="Done" onClose={() => setIsConnecting(false)} />
      </Show>
    </>
  );
}
