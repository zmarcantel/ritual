import { Show } from "solid-js";
import { CommandButton } from "../components/CommandButton.tsx";
import type { Connection } from "../station/station.ts";

/** Takes the place of all of Ritual while Decaid is in a gateway mode that Ritual can't work in. */
export function WrongMode(props: { readonly connection: Extract<Connection, { type: "wrongMode" }> }) {
  return (
    <main class="message">
      <h1>Ritual needs Decaid's tracking mode</h1>
      <Show when={props.connection.mode === "disabled"}>
        <p>Decaid's gateway mode is off, so its own screen would cover Ritual during every shot.</p>
      </Show>
      <Show when={props.connection.mode === "full"}>
        <p>Decaid is in full gateway mode, so it wouldn't stop a shot at its target weight, or save it.</p>
      </Show>
      <Show when={props.connection.mode === "unknown"}>
        <p>Decaid is in a gateway mode that Ritual doesn't know.</p>
      </Show>
      <p>
        In tracking mode, Ritual stays on screen, and Decaid stops shots at their target weight and saves them. This
        setting applies to every skin.
      </p>
      <CommandButton command={() => props.connection.switchToTracking()}>Switch to tracking</CommandButton>
    </main>
  );
}
