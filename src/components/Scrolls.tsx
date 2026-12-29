import { onCleanup, type ParentProps } from "solid-js";
import styles from "./Scrolls.module.css";

/** In px. About half a row, so that whatever is cut off there is clearly not the last. */
const DEEPEST = 40;

interface Props extends ParentProps {
  readonly class?: string | undefined;
  readonly ref?: (element: HTMLDivElement) => void;
  readonly onScroll?: () => void;
}

/**
 * Something that scrolls, and fades out at the bottom while there's more. Without that, nobody can tell when the last row that fits ends
 * exactly at the edge. Give the background to what's around it, or that fades too.
 */
export function Scrolls(props: Props) {
  let element!: HTMLDivElement;
  function look(): void {
    const below = element.scrollHeight - element.clientHeight - element.scrollTop;
    // Something that opened over the page from in here would be cut off along with it.
    const isCovered = element.querySelector("[aria-modal]") !== null;
    // As deep as what's left, so it's gone at the end without an animation. Some browsers are up to 1px off there.
    const fade = below > 1 && !isCovered ? Math.min(below, DEEPEST) : 0;
    element.toggleAttribute("data-more", fade > 0);
    element.style.setProperty("--fade", `${fade}px`);
  }
  // What's in it can grow while its own size stays the same, so the children are watched as well.
  const sizes = new ResizeObserver(look);
  const contents = new MutationObserver((changes) => {
    if (changes.some(({ target }) => target === element)) watch();
    else look();
  });
  function watch(): void {
    sizes.disconnect();
    sizes.observe(element);
    for (const child of element.children) sizes.observe(child);
  }
  onCleanup(() => {
    sizes.disconnect();
    contents.disconnect();
  });
  return (
    <div
      class={[styles.scrolls, props.class]}
      ref={(created) => {
        element = created;
        contents.observe(created, { childList: true, subtree: true });
        watch();
        props.ref?.(created);
      }}
      onScroll={() => {
        look();
        props.onScroll?.();
      }}
    >
      {props.children}
    </div>
  );
}
