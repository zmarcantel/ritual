import { Errored, Match, Switch } from "solid-js";
import { Debug } from "./screens/Debug.tsx";
import { Failed } from "./screens/Failed.tsx";
import { WrongMode } from "./screens/WrongMode.tsx";
import { useStation } from "./station/context.ts";

export function App() {
  return (
    <Errored fallback={(error) => <Failed error={error()} />}>
      <Screen />
    </Errored>
  );
}

function Screen() {
  const station = useStation();
  /** Narrowed to the kind that has a way out. */
  const wrongMode = () => (station.connection.type === "wrongMode" ? station.connection : undefined);
  return (
    <Switch>
      <Match when={station.connection.type === "connecting"}>
        <main class="message">
          <h1>Ritual</h1>
          <p role="status">Looking for Decaid…</p>
        </main>
      </Match>
      <Match when={station.connection.type === "lost"}>
        <main class="message">
          <h1>Ritual</h1>
          <p role="status">The connection to Decaid was lost. Trying again…</p>
        </main>
      </Match>
      <Match when={wrongMode()}>{(connection) => <WrongMode connection={connection()} />}</Match>
      <Match when={station.connection.type === "ready"}>
        <Debug />
      </Match>
    </Switch>
  );
}
