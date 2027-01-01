import { createSignal, For, Match, Show, Switch, untrack } from "solid-js";
import { AI_IDS, AIS, type AiId, type AiProblem } from "../bag/ais.ts";
import { GiveKey } from "../bag/GiveKey.tsx";
import { problemText, useReader } from "../bag/reader.ts";
import { createOpener } from "../bag/sealed.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { useStation } from "../station/context.ts";
import { CodeForPhone } from "./CodeForPhone.tsx";
import { ConnectedAi } from "./ConnectedAi.tsx";
import styles from "./ConnectAi.module.css";

type Stage =
  | { readonly type: "choose" }
  | { readonly type: "phone"; readonly ai: AiId }
  | { readonly type: "here"; readonly ai: AiId }
  /** The key came from the phone. */
  | { readonly type: "checking"; readonly ai: AiId }
  | { readonly type: "problem"; readonly ai: AiId; readonly key: string; readonly problem: AiProblem }
  | { readonly type: "connected"; readonly ai: AiId; readonly isNew: boolean };

interface Props {
  /** What it goes on to with an AI, such as "Scan bag". */
  readonly done: string;
  /** With an AI or without. */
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
  const title = () => {
    const now = stage();
    if (now.type === "choose") return "Automatic scanning";
    return now.type === "connected" ? `${AIS[now.ai].name} is connected` : `Connect ${AIS[now.ai].name}`;
  };
  return (
    <Sheet
      title={title()}
      onClose={() => props.onClose()}
      actions={
        <Switch fallback={<Pill onPress={() => props.onClose()}>Cancel</Pill>}>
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
            <Pill isMain onPress={() => props.onClose()}>
              {props.done}
            </Pill>
          </Match>
        </Switch>
      }
    >
      <Switch>
        <Match when={at("choose")}>
          <p class={styles.about}>Connect an AI once, and this tablet's camera does the rest.</p>
          <For each={AI_IDS}>
            {(id) => <SheetRow name={AIS[id].name} detail={AIS[id].about} isChosen={false} onPress={() => start(id)} />}
          </For>
        </Match>
        <Match when={at("phone")} keyed>
          {({ ai }) => (
            <KeyFromPhone
              ai={ai}
              address={address ?? ""}
              onKey={(key) => void connect(ai, key)}
              onHere={() => setStage({ type: "here", ai })}
            />
          )}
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
              <ConnectedAi onDisconnected={() => setStage({ type: "choose" })} />
            </>
          )}
        </Match>
      </Switch>
    </Sheet>
  );
}

interface KeyFromPhoneProps {
  readonly ai: AiId;
  readonly address: string;
  readonly onKey: (key: string) => void;
  readonly onHere: () => void;
}
/** The key comes locked, and only what's made here can open it, for as long as the code is shown. */
function KeyFromPhone(props: KeyFromPhoneProps) {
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
      onHere={() => props.onHere()}
    />
  );
}
