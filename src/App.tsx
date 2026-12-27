import { Errored, Match, Show, Switch } from "solid-js";
import { ComingTab } from "./screens/ComingTab.tsx";
import { Companion } from "./screens/Companion.tsx";
import { Debug } from "./screens/Debug.tsx";
import { Failed } from "./screens/Failed.tsx";
import { WrongMode } from "./screens/WrongMode.tsx";
import { createFit } from "./shell/fit.ts";
import { Shell } from "./shell/Shell.tsx";
import { useStation } from "./station/context.ts";
import { createTheme, ThemeContext } from "./theme/theme.ts";

export function App() {
  const theme = createTheme();
  return (
    <ThemeContext value={theme}>
      <Errored fallback={(error) => <Failed error={error()} />}>
        <Screen />
      </Errored>
    </ThemeContext>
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
        <Ready />
      </Match>
    </Switch>
  );
}

function Ready() {
  const fit = createFit();
  /** Narrowed to the kind that the shell is for. */
  const tablet = () => {
    const now = fit();
    return now.type === "tablet" ? now : undefined;
  };
  return (
    <Show when={tablet()} fallback={<Companion />}>
      {(now) => (
        <Shell fit={now()}>
          {(tab) => (
            <Show when={tab.value === "drinks"} fallback={<ComingTab tab={tab} />}>
              <Debug />
            </Show>
          )}
        </Shell>
      )}
    </Show>
  );
}
