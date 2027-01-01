import { createSignal, Match, onSettled, Switch } from "solid-js";
import { AIS } from "../bag/ais.ts";
import { AskAi } from "../bag/AskAi.tsx";
import { GiveKey } from "../bag/GiveKey.tsx";
import { seal } from "../bag/sealed.ts";
import type { Wanted } from "../bag/wanted.ts";
import { Pill } from "../components/Pill.tsx";
import type { FromPhone, Told } from "../station/phone.ts";
import styles from "./PhonePage.module.css";

interface Props {
  /** What the code asks for. `undefined` if it isn't one of ours. */
  readonly wanted: Wanted | undefined;
  readonly tell: (what: FromPhone) => Promise<Told>;
}

/** What a phone shows after it scanned the code on the tablet. It isn't Ritual: it only passes something on. */
export function PhonePage(props: Props) {
  /** `ready` until something else is known, because somebody can begin before the tablet has answered. */
  const [state, setState] = createSignal<"ready" | "sent" | Exclude<Told, "told">>("ready");
  async function open(): Promise<void> {
    const told = await props.tell({ type: "opened" });
    setState(told === "told" ? "ready" : told);
  }
  onSettled(() => void open());
  async function send(text: string): Promise<string | undefined> {
    const told = await props.tell({ type: "answered", text });
    if (told === "unreachable") return "It didn't reach the tablet. Is this phone on the same Wi-Fi?";
    setState(told === "told" ? "sent" : told);
    return undefined;
  }
  const asks = () => (props.wanted?.type === "bag" ? props.wanted.asks : "details");
  const key = () => (props.wanted?.type === "key" ? props.wanted : undefined);
  return (
    <main class={styles.page}>
      <Switch>
        <Match when={state() === "ready" && key()}>
          {(wanted) => (
            <>
              <h1>Connect {AIS[wanted().ai].name}</h1>
              <GiveKey ai={wanted().ai} onKey={(text) => send(seal(text, wanted().publicKey))} />
              <p>The key is locked before it leaves your phone. Only your tablet can open it.</p>
            </>
          )}
        </Match>
        <Match when={state() === "ready"}>
          <h1>{asks() === "picture" ? "Bag picture" : "Scan a bag"}</h1>
          <AskAi asks={asks()} onAnswer={send} />
        </Match>
        <Match when={state() === "sent"}>
          <h1>It's on your tablet</h1>
          <p role="status">Check it there. You can close this page.</p>
        </Match>
        <Match when={state() === "gone"}>
          <h1>The tablet isn't waiting</h1>
          <p role="status">Open the code there again, and scan the new one.</p>
        </Match>
        <Match when={state() === "unreachable"}>
          <h1>The tablet doesn't answer</h1>
          <p role="status">Is this phone on the same Wi-Fi?</p>
          <Pill isMain onPress={() => void open()}>
            Try again
          </Pill>
        </Match>
      </Switch>
    </main>
  );
}
