import { createSignal, Match, Show, Switch, untrack } from "solid-js";
import { readAnswer, type ReadBag } from "../bag/answer.ts";
import { AskAi } from "../bag/AskAi.tsx";
import { useReader } from "../bag/reader.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import type { CoffeeId } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import { CheckBag } from "./CheckBag.tsx";
import { CodeForPhone } from "./CodeForPhone.tsx";
import { ConnectAi } from "./ConnectAi.tsx";
import { PhotographBag } from "./PhotographBag.tsx";
import styles from "./ScanBag.module.css";

interface Props {
  /** Whose recipe a new coffee starts with. */
  readonly like: CoffeeId | undefined;
  readonly onAdded: (id: CoffeeId) => void;
  /** Back to the form. */
  readonly onClose: () => void;
}

/** Reads a bag, and has somebody check what was found. With an AI connected, this tablet takes the photo. Otherwise it's somebody's own app. */
export function ScanBag(props: Props) {
  const reader = useReader();
  const [bag, setBag] = createSignal<ReadBag>();
  const [isConnecting, setIsConnecting] = createSignal(false);
  return (
    <Switch
      fallback={<WithApp onBag={setBag} onConnect={() => setIsConnecting(true)} onClose={() => props.onClose()} />}
    >
      <Match when={bag()} keyed>
        {(read) => (
          <CheckBag bag={read} like={props.like} onAdded={(id) => props.onAdded(id)} onClose={() => props.onClose()} />
        )}
      </Match>
      <Match when={isConnecting()}>
        <ConnectAi onClose={() => setIsConnecting(false)} />
      </Match>
      <Match when={reader.connected?.ai}>
        {(ai) => (
          <PhotographBag
            ai={ai()}
            onBag={setBag}
            onChangeAi={() => setIsConnecting(true)}
            onClose={() => props.onClose()}
          />
        )}
      </Match>
    </Switch>
  );
}

interface WithAppProps {
  readonly onBag: (bag: ReadBag) => void;
  readonly onConnect: () => void;
  readonly onClose: () => void;
}

/** With somebody's own AI app, on their phone or here. */
function WithApp(props: WithAppProps) {
  const station = useStation();
  const address = untrack(() => station.decaid?.address);
  const [isHere, setIsHere] = createSignal(address === undefined);
  function take(text: string): void {
    const answer = readAnswer(text);
    // The phone's page only passes on what can be read, but anything on the network can write there.
    if (answer.type === "bag") props.onBag(answer.bag);
  }
  async function takeHere(text: string): Promise<undefined> {
    take(text);
  }
  return (
    <Sheet
      title="Scan bag"
      onClose={() => props.onClose()}
      actions={
        <>
          <div class={styles.first}>
            <Pill onPress={() => props.onConnect()}>Connect an AI</Pill>
          </div>
          <Show when={!isHere()}>
            <Pill onPress={() => setIsHere(true)}>Do it on this tablet instead</Pill>
          </Show>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
        </>
      }
    >
      <Switch>
        <Match when={isHere()}>
          <AskAi onAnswer={takeHere} />
        </Match>
        <Match when={address}>
          {(where) => (
            <CodeForPhone
              address={where()}
              about="Your phone takes the photo."
              wanted={(visit) => ({ type: "bag", visit })}
              meanwhile="Go on with your phone. The coffee appears here by itself."
              onAnswer={take}
            />
          )}
        </Match>
      </Switch>
    </Sheet>
  );
}
