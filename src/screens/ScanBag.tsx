import { createSignal, Match, onSettled, Show, Switch, untrack } from "solid-js";
import type { AiId } from "../bag/ais.ts";
import { readAnswer, type ReadBag } from "../bag/answer.ts";
import { AskAi } from "../bag/AskAi.tsx";
import type { Asks } from "../bag/question.ts";
import { problemText, useReader } from "../bag/reader.ts";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { BagLook } from "../station/bag-look.ts";
import type { CoffeeId, CoffeeNames } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import { CheckBag } from "./CheckBag.tsx";
import { CodeForPhone } from "./CodeForPhone.tsx";
import { ConnectAi } from "./ConnectAi.tsx";
import { PictureSwitch } from "./CoffeePicture.tsx";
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
  const { coffees } = useStation();
  const { preferences } = useKitchen();
  const [bag, setBag] = createSignal<ReadBag>();
  /** What the bag looks like can come after the coffee was saved, and nobody waits for it. */
  let look: Promise<BagLook | undefined> = Promise.resolve(undefined);
  const looking = new AbortController();
  let isAdded = false;
  onSettled(() => () => {
    if (!isAdded) looking.abort();
  });
  function takeFromApp(read: ReadBag): void {
    look = Promise.resolve(read.look);
    setBag(read);
  }
  function takeFromPhoto(read: ReadBag, photo: string): void {
    const { roaster = "", name = "" } = read.facts;
    if (untrack(() => preferences.now.bagPictures)) look = lookAt(photo, { roaster, name });
    setBag(read);
  }
  async function lookAt(photo: string, names: CoffeeNames): Promise<BagLook | undefined> {
    const answer = await reader.look(photo, names, looking.signal);
    if (answer.type === "look") return answer.look;
    if (!looking.signal.aborted) console.warn("There's no picture of the bag:", answer);
    return undefined;
  }
  async function readPhoto(photo: string, signal: AbortSignal, ai: AiId): Promise<string | undefined> {
    const answer = await reader.read(photo, signal);
    if (signal.aborted) return undefined;
    if (answer.type === "problem") return problemText(answer.problem, ai);
    const read = readAnswer(answer.text);
    if (read.type !== "bag") return "No bag could be read in that photo. Go closer, and keep it still.";
    takeFromPhoto(read.bag, photo);
    return undefined;
  }
  async function keepLook(id: CoffeeId): Promise<void> {
    const found = await look;
    const result = found && (await coffees.changeLook(id, found));
    if (result && result.type !== "done") console.warn("The picture of the bag wasn't kept:", result);
  }
  function finish(id: CoffeeId): void {
    isAdded = true;
    void keepLook(id);
    props.onAdded(id);
  }
  const [isConnecting, setIsConnecting] = createSignal(false);
  return (
    <Switch
      fallback={<WithApp onBag={takeFromApp} onConnect={() => setIsConnecting(true)} onClose={() => props.onClose()} />}
    >
      <Match when={bag()} keyed>
        {(read) => <CheckBag bag={read} like={props.like} onAdded={finish} onClose={() => props.onClose()} />}
      </Match>
      <Match when={isConnecting()}>
        <ConnectAi done="Scan bag" onClose={() => setIsConnecting(false)} />
      </Match>
      <Match when={reader.connected?.ai}>
        {(ai) => (
          <PhotographBag
            title="Scan bag"
            ai={ai()}
            choice={<PictureSwitch />}
            read={(photo, signal) => readPhoto(photo, signal, ai())}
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
  const { preferences } = useKitchen();
  const address = untrack(() => station.decaid?.address);
  const asks = (): Asks => (preferences.now.bagPictures ? "both" : "details");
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
            <Pill onPress={() => props.onConnect()}>Set up automatic scanning</Pill>
          </div>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
        </>
      }
    >
      <Switch>
        <Match when={isHere()}>
          <>
            <div class={styles.choice}>
              <PictureSwitch />
            </div>
            <AskAi asks={asks()} onAnswer={takeHere} />
          </>
        </Match>
        <Match when={address}>
          {(where) => (
            /* What the phone asks for is in the code, so there's another one when that changes. */
            <Show when={asks()} keyed>
              {(asked) => (
                <CodeForPhone
                  address={where()}
                  about="Your phone takes the photo."
                  wanted={(visit) => ({ type: "bag", visit, asks: asked })}
                  choice={<PictureSwitch />}
                  meanwhile="Go on with your phone. The coffee appears here by itself."
                  onAnswer={take}
                  onHere={() => setIsHere(true)}
                />
              )}
            </Show>
          )}
        </Match>
      </Switch>
    </Sheet>
  );
}
