import { createSignal, Show } from "solid-js";
import { createOverlay } from "./overlay.ts";
import styles from "./Tip.module.css";

/** In px of the shell. Its right side is level with the link's, because that's where the room ends. */
interface Corner {
  readonly right: number;
  readonly top: number;
}

interface Props {
  /** On the link, such as "Tips!". */
  readonly label: string;
  /** One line. It never wraps, so keep it short. */
  readonly text: string;
}

const GAP = 6;

function cornerFor(link: HTMLElement): Corner {
  const width = link.offsetParent?.clientWidth ?? 0;
  return {
    right: width - link.offsetLeft - link.offsetWidth,
    top: link.offsetTop + link.offsetHeight + GAP,
  };
}

/** A quiet link that says one line more when it's tapped. A tap beside it closes that. */
export function Tip(props: Props) {
  let link!: HTMLButtonElement;
  const [corner, setCorner] = createSignal<Corner>();
  return (
    <>
      <button
        type="button"
        class={styles.link}
        ref={link}
        aria-haspopup="dialog"
        onClick={() => setCorner(cornerFor(link))}
      >
        {props.label}
      </button>
      <Show when={corner()}>{(at) => <Said {...props} corner={at()} onClose={() => setCorner(undefined)} />}</Show>
    </>
  );
}

function Said(props: Props & { readonly corner: Corner; readonly onClose: () => void }) {
  const overlay = createOverlay(() => props.onClose(), "above");
  return (
    <div class={styles.scrim} onClick={() => props.onClose()}>
      <p
        class={styles.said}
        style={{ right: `${props.corner.right}px`, top: `${props.corner.top}px` }}
        role="dialog"
        aria-modal="true"
        aria-label={props.label}
        {...overlay}
      >
        {props.text}
      </p>
    </div>
  );
}
