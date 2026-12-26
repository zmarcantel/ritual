import { Caught } from "../components/Caught.tsx";
import { CommandButton } from "../components/CommandButton.tsx";
import { useStation } from "../station/context.ts";

/**
 * Takes the place of all of Ritual when it fails and nothing else caught that. It uses as little as it can, because
 * anything that it relied on could be what failed.
 */
export function Failed(props: { readonly error: unknown }) {
  const station = useStation();
  return (
    <Caught what="Ritual failed:" error={props.error}>
      <main class="message">
        <h1>Something went wrong in Ritual</h1>
        <p>The machine carries on by itself. If it's making something, watch it, and stop it here or on the machine.</p>
        <div class="controls">
          <CommandButton canRepeat command={() => station.machine?.stop() ?? Promise.resolve({ type: "unreachable" })}>
            Stop the machine
          </CommandButton>
          <button type="button" onClick={() => location.reload()}>
            Restart Ritual
          </button>
        </div>
      </main>
    </Caught>
  );
}
