import { createSignal, Match, onSettled, Show, Switch, untrack } from "solid-js";
import { readAnswer, type ReadBag } from "../bag/answer.ts";
import { AskAi } from "../bag/AskAi.tsx";
import { Pill } from "../components/Pill.tsx";
import { QrCode } from "../components/QrCode.tsx";
import { Sheet } from "../components/Sheet.tsx";
import type { CoffeeId } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import { newVisit, type FromPhone } from "../station/phone.ts";
import { CheckBag } from "./CheckBag.tsx";
import styles from "./ScanBag.module.css";

interface Props {
  /** Whose recipe a new coffee starts with. */
  readonly like: CoffeeId | undefined;
  readonly onAdded: (id: CoffeeId) => void;
  /** Back to the form. */
  readonly onClose: () => void;
}

/** Reads a bag with somebody's own AI app, on their phone or here, and has them check what it found. */
export function ScanBag(props: Props) {
  const station = useStation();
  const address = untrack(() => station.decaid?.address);
  const [isHere, setIsHere] = createSignal(address === undefined);
  const [bag, setBag] = createSignal<ReadBag>();
  function take(text: string): void {
    const answer = readAnswer(text);
    // The phone's page only passes on what can be read, but anything on the network can write there.
    if (answer.type === "bag") setBag(answer.bag);
  }
  async function takeHere(text: string): Promise<undefined> {
    take(text);
  }
  return (
    <Show
      when={bag()}
      keyed
      fallback={
        <Sheet
          title="Scan bag"
          onClose={() => props.onClose()}
          actions={
            <>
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
            <Match when={address}>{(where) => <OnPhone address={where()} onAnswer={take} />}</Match>
          </Switch>
        </Sheet>
      }
    >
      {(read) => (
        <CheckBag bag={read} like={props.like} onAdded={(id) => props.onAdded(id)} onClose={() => props.onClose()} />
      )}
    </Show>
  );
}

/** The code, for as long as it's shown. Closing it is the end of what the phone can do. */
function OnPhone(props: { readonly address: string; readonly onAnswer: (text: string) => void }) {
  const { phone } = useStation();
  const visit = newVisit();
  const [isOpened, setIsOpened] = createSignal(false);
  function hear(heard: FromPhone): void {
    if (heard.type === "opened") setIsOpened(true);
    else props.onAnswer(heard.text);
  }
  onSettled(() => phone.listen(visit, hear));
  const link = () => {
    const page = new URL("phone.html", location.href);
    // What this page has is often "localhost", which on the phone is the phone itself.
    page.hostname = props.address;
    page.hash = visit;
    return page.href;
  };
  return (
    <div class={styles.phone}>
      <p>Your phone takes the photo.</p>
      <QrCode text={link()} label="A code for your phone's camera" />
      <p role="status">
        <Show
          when={isOpened()}
          fallback={
            <>
              Scan with your phone's camera.
              <br />
              Both need to be on the same Wi-Fi.
            </>
          }
        >
          Go on with your phone. The coffee appears here by itself.
        </Show>
      </p>
    </div>
  );
}
