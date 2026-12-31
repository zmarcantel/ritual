import { createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { AI_IDS, AIS, type AiId, type AiProblem } from "../bag/ais.ts";
import { GiveKey } from "../bag/GiveKey.tsx";
import type { HowKept } from "../bag/key-safe.ts";
import { problemText, useReader } from "../bag/reader.ts";
import { createOpener } from "../bag/sealed.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { useStation } from "../station/context.ts";
import { CodeForPhone } from "./CodeForPhone.tsx";
import styles from "./ConnectAi.module.css";

type Stage =
  | { readonly type: "choose" }
  | { readonly type: "phone"; readonly ai: AiId }
  | { readonly type: "here"; readonly ai: AiId }
  /** The key came from the phone. */
  | { readonly type: "checking"; readonly ai: AiId }
  | { readonly type: "problem"; readonly ai: AiId; readonly key: string; readonly problem: AiProblem }
  | { readonly type: "connected"; readonly ai: AiId; readonly isNew: boolean };

const WHERE: Readonly<Record<HowKept, string>> = {
  locked: "It's locked on this tablet, and isn't in Decaid.",
  hidden: "It's hidden on this tablet, and isn't in Decaid.",
  forgotten: "This tablet can't keep it, so it's gone when Ritual closes.",
};

interface Props {
  /** Back to scanning, with an AI or without. */
  readonly onClose: () => void;
}

/** Connects an AI with somebody's own key, which is made on their phone, and disconnects it again. */
export function ConnectAi(props: Props) {
  const reader = useReader();
  const { address } = untrack(() => useStation().decaid) ?? {};
  const before = untrack(() => reader.connected?.ai);
  const [stage, setStage] = createSignal<Stage>(
    before ? { type: "connected", ai: before, isNew: false } : { type: "choose" },
  );
  /** Narrowed to one kind, for a `Match`. */
  const at = <Type extends Stage["type"]>(type: Type) => {
    const now = stage();
    return now.type === type ? (now as Extract<Stage, { type: Type }>) : undefined;
  };
  const start = (ai: AiId) => setStage({ type: address === undefined ? "here" : "phone", ai });
  async function connect(ai: AiId, key: string): Promise<void> {
    setStage({ type: "checking", ai });
    const problem = await reader.connect(ai, key);
    setStage(problem ? { type: "problem", ai, key, problem } : { type: "connected", ai, isNew: true });
  }
  async function connectHere(ai: AiId, key: string): Promise<string | undefined> {
    const problem = await reader.connect(ai, key);
    if (problem) return problemText(problem, ai);
    setStage({ type: "connected", ai, isNew: true });
    return undefined;
  }
  async function disconnect(): Promise<void> {
    await reader.disconnect();
    setStage({ type: "choose" });
  }
  const title = () => {
    const now = stage();
    if (now.type === "choose") return "Connect an AI";
    return now.type === "connected" ? `${AIS[now.ai].name} is connected` : `Connect ${AIS[now.ai].name}`;
  };
  return (
    <Sheet
      title={title()}
      onClose={() => props.onClose()}
      actions={
        <Switch fallback={<Pill onPress={() => props.onClose()}>Cancel</Pill>}>
          <Match when={at("phone")}>
            {(now) => (
              <>
                <Pill onPress={() => setStage({ type: "here", ai: now().ai })}>Do it on this tablet instead</Pill>
                <Pill onPress={() => props.onClose()}>Cancel</Pill>
              </>
            )}
          </Match>
          <Match when={at("problem")}>
            {(now) => (
              <>
                <Pill onPress={() => start(now().ai)}>Use another key</Pill>
                <Pill isMain onPress={() => void connect(now().ai, now().key)}>
                  Try again
                </Pill>
              </>
            )}
          </Match>
          <Match when={at("connected")}>
            <div class={styles.first}>
              <Pill onPress={() => void disconnect()}>Disconnect</Pill>
            </div>
            <Pill isMain onPress={() => props.onClose()}>
              Scan bag
            </Pill>
          </Match>
        </Switch>
      }
    >
      <Switch>
        <Match when={at("choose")}>
          <p class={styles.about}>Then Ritual reads a bag by itself, with this tablet's camera.</p>
          <For each={AI_IDS}>
            {(id) => <SheetRow name={AIS[id].name} detail={AIS[id].about} isChosen={false} onPress={() => start(id)} />}
          </For>
        </Match>
        <Match when={at("phone")} keyed>
          {({ ai }) => <KeyFromPhone ai={ai} address={address ?? ""} onKey={(key) => void connect(ai, key)} />}
        </Match>
        <Match when={at("here")} keyed>
          {({ ai }) => <GiveKey ai={ai} onKey={(key) => connectHere(ai, key)} />}
        </Match>
        <Match when={at("checking")}>
          <p role="status" class={styles.about}>
            Trying the key…
          </p>
        </Match>
        <Match when={at("problem")}>
          {(now) => (
            <p role="alert" class={styles.problem}>
              {problemText(now().problem, now().ai)}
            </p>
          )}
        </Match>
        <Match when={at("connected")}>
          {(now) => (
            <>
              <Show when={now().isNew}>
                <p role="status" class={styles.good}>
                  The key works.
                </p>
              </Show>
              <p class={styles.about}>{WHERE[reader.connected?.how ?? "forgotten"]}</p>
              <p class={styles.about}>
                Disconnect deletes it here. To end it for good, delete it at {AIS[now().ai].maker} too.
              </p>
            </>
          )}
        </Match>
      </Switch>
    </Sheet>
  );
}

/** The key comes locked, and only what's made here can open it, for as long as the code is shown. */
function KeyFromPhone(props: { readonly ai: AiId; readonly address: string; readonly onKey: (key: string) => void }) {
  const opener = createOpener();
  const { publicKey } = opener;
  function take(sealed: string): void {
    const key = opener.open(sealed);
    // Anything on the network can write there, but it can't have been locked for this code.
    if (key !== undefined) props.onKey(key);
  }
  return (
    <CodeForPhone
      address={props.address}
      about="Sign in on your phone, where your passwords are."
      wanted={(visit) => ({ type: "key", visit, ai: props.ai, publicKey })}
      meanwhile="Go on with your phone. The key comes here by itself."
      onAnswer={take}
    />
  );
}
