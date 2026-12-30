import { createContext, createSignal, For, Show, useContext, type ParentProps } from "solid-js";
import { markNumber, marksShown, pictureOf, setMarksShown, setTheme, theme, type ScreenName } from "./pictures";
import styles from "./design.module.css";

interface Marked {
  name: ScreenName;
  point: (mark: string | undefined) => void;
}

const MarkedPicture = createContext<Marked | null>(null);

/** Pictures no taller than this show one part, and follow what was chosen on the others. */
const CLOSE_UP = 400;

const percent = (part: number | undefined) => `${(part ?? 0) * 100}%`;

/** A picture of Ritual, with numbers on the parts that the `<Mark>`s inside it write about. */
export function Screen(props: ParentProps<{ name: ScreenName; alt: string }>) {
  const picture = () => pictureOf(props.name);
  // Numbers that nothing below explains would only be in the way. Asking for the children themselves would make them a second time.
  const isExplained = "children" in props;
  const marks = () => (isExplained ? Object.entries(picture().marks) : []);
  const [pointed, setPointed] = createSignal<string>();
  const file = () => `${import.meta.env.BASE_URL}pictures/${props.name}-${theme()}.webp`;

  const marked: Marked = {
    // A getter, so that it's read where it's used, and stays up to date.
    get name() {
      return props.name;
    },
    point: setPointed,
  };
  return (
    <figure class={styles.screen}>
      <div class={styles.picture} style={{ "max-width": `${picture().width}px` }}>
        <a href={file()} target="_blank" rel="noopener">
          <img src={file()} alt={props.alt} width={picture().width} height={picture().height} loading="lazy" />
        </a>
        <Show when={marksShown()}>
          <For each={marks()}>
            {([mark, box], index) => (
              <span
                class={styles.box}
                data-pointed={pointed() === mark ? "" : undefined}
                aria-hidden="true"
                style={{ left: percent(box[0]), top: percent(box[1]), width: percent(box[2]), height: percent(box[3]) }}
              >
                <b class={styles.number}>{index() + 1}</b>
              </span>
            )}
          </For>
        </Show>
      </div>
      <Show when={picture().height > CLOSE_UP}>
        <div class={styles.controls}>
          <button type="button" onClick={() => setTheme(theme() === "dark" ? "light" : "dark")}>
            {theme() === "dark" ? "Show light" : "Show dark"}
          </button>
          <Show when={marks().length > 0}>
            <button type="button" onClick={() => setMarksShown(!marksShown())}>
              {marksShown() ? "Hide markers" : "Show markers"}
            </button>
          </Show>
        </div>
      </Show>
      <MarkedPicture value={marked}>
        <div class={styles.legend}>{props.children}</div>
      </MarkedPicture>
    </figure>
  );
}

/** What there is to know about one marked part of the `<Screen>` around it. */
export function Mark(props: ParentProps<{ at: string }>) {
  const picture = useContext(MarkedPicture);
  if (!picture) throw new Error("A <Mark> has to be inside a <Screen>.");
  return (
    <div
      class={styles.mark}
      onPointerEnter={() => picture.point(props.at)}
      onPointerLeave={() => picture.point(undefined)}
    >
      <b class={styles.number}>{markNumber(picture.name, props.at)}</b>
      <div>{props.children}</div>
    </div>
  );
}
