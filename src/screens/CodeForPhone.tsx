import type { JSX } from "@solidjs/web";
import { createSignal, onSettled, Show, untrack } from "solid-js";
import { hashOf, type Wanted } from "../bag/wanted.ts";
import { QrCode } from "../components/QrCode.tsx";
import { QuietLink } from "../components/QuietLink.tsx";
import { useStation } from "../station/context.ts";
import { newVisit, type FromPhone, type VisitId } from "../station/phone.ts";
import styles from "./CodeForPhone.module.css";

interface Props {
  /** Where the tablet is on the network. */
  readonly address: string;
  /** Why it's done on the phone. */
  readonly about: string;
  /** What the phone is asked for. */
  readonly wanted: (visit: VisitId) => Wanted;
  /** Once the phone is there. */
  readonly meanwhile: string;
  /** What somebody can choose until the phone is there. */
  readonly choice?: JSX.Element;
  readonly onAnswer: (text: string) => void;
  /** Does the same steps here, for somebody without a phone. */
  readonly onHere: () => void;
}

/** The code, for as long as it's shown. Closing it is the end of what the phone can do. */
export function CodeForPhone(props: Props) {
  const { phone } = useStation();
  const wanted = untrack(() => props.wanted(newVisit()));
  const [isOpened, setIsOpened] = createSignal(false);
  function hear(heard: FromPhone): void {
    if (heard.type === "opened") setIsOpened(true);
    else props.onAnswer(heard.text);
  }
  onSettled(() => phone.listen(wanted.visit, hear));
  const link = () => {
    const page = new URL("phone.html", location.href);
    // What this page has is often "localhost", which on the phone is the phone itself.
    page.hostname = props.address;
    page.hash = hashOf(wanted);
    return page.href;
  };
  return (
    <div class={styles.phone}>
      <p>{props.about}</p>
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
          {props.meanwhile}
        </Show>
      </p>
      <Show when={!isOpened()}>{props.choice}</Show>
      <QuietLink onPress={() => props.onHere()}>Open link on tablet</QuietLink>
    </div>
  );
}
