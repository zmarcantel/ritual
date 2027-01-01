import { createSignal, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { AIS, canBeKey, type AiId } from "./ais.ts";
import { PhoneSteps } from "./PhoneSteps.tsx";

interface Props {
  readonly ai: AiId;
  /** With something that can be a key. What it gives back is why that didn't work. */
  readonly onKey: (key: string) => Promise<string | undefined>;
}

/** How somebody makes a key at an AI, and pastes it. It's on the phone's page, and in Ritual for whoever does it on the tablet. */
export function GiveKey(props: Props) {
  const ai = () => AIS[props.ai];
  const [key, setKey] = createSignal("");
  const [problem, setProblem] = createSignal<string>();
  const [canRetry, setCanRetry] = createSignal(false);

  async function take(text: string): Promise<void> {
    setKey(text);
    setCanRetry(false);
    const pasted = text.trim();
    if (!canBeKey(pasted)) return void setProblem(pasted === "" ? undefined : "That isn't a key. Copy only the key.");
    setProblem(undefined);
    const why = await props.onKey(pasted);
    setProblem(why);
    setCanRetry(why !== undefined);
    if (why === undefined) setKey("");
  }
  return (
    <PhoneSteps>
      <li>
        <h3>Sign in and copy the key</h3>
        <p>Make a new key there. It's a long row of letters and digits.</p>
        {/* In a tab of its own, because this one has the field to come back to. */}
        <a href={ai().keyPage} target="_blank" rel="noreferrer">
          Open {ai().maker}
        </a>
      </li>
      <li>
        <h3>Come back and paste</h3>
        <input
          type="password"
          aria-label="The key"
          placeholder="Hold here, then tap Paste"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          value={key()}
          onInput={(event) => void take(event.currentTarget.value)}
        />
        <Show when={problem()}>{(text) => <p role="alert">{text()}</p>}</Show>
        <Show when={canRetry()}>
          <Pill onPress={() => void take(key())}>Try again</Pill>
        </Show>
      </li>
    </PhoneSteps>
  );
}
