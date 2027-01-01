import { createSignal, onCleanup, untrack } from "solid-js";

interface Typing<T> {
  /** What's in the field before anybody types. */
  readonly text: () => string;
  /** What was typed, or `undefined` if that says nothing, or nothing new. */
  readonly read: (text: string) => T | undefined;
  readonly take: (value: T) => void;
}

/**
 * For a field whose text counts once somebody is done with it, because half a number isn't one. Give the field all of what this returns.
 */
export function createTyping<T>({ text, read, take }: Typing<T>) {
  /** The field, while somebody types in it. */
  let typing: HTMLInputElement | undefined;
  /**
   * What's in it since then. A new value, such as from a coffee that was just chosen, waits until somebody is done: it would take the
   * place of half a number, or what's typed would end up behind it, because what was selected isn't any more.
   */
  const [typed, setTyped] = createSignal<string>();
  /** What was in it when somebody tapped it. */
  let before = "";
  /** Whoever only tapped it says nothing, also when there's a new value by now. */
  const readNew = (now: string) => (now === before ? undefined : read(now));
  // Safari leaves the keyboard open when a button is tapped, and that button may need what was typed, such as Save.
  const leave = ({ target }: PointerEvent) => {
    keepCursor();
    if (target !== typing) typing?.blur();
  };
  // Safari puts the cursor where the finger was, even after the click, and what's typed would end up in the middle of the old number.
  // So the first time that it does, all of it is selected again. From the next touch or key on, the cursor stays where it's put.
  function selectAgain(): void {
    if (!typing || typing.selectionStart !== typing.selectionEnd) return;
    keepCursor();
    typing.select();
  }
  const keepCursor = () => document.removeEventListener("selectionchange", selectAgain);
  function stop(): void {
    typing = undefined;
    keepCursor();
    document.removeEventListener("pointerdown", leave, true);
  }
  // The page can change under the keyboard, when a shot starts at the group head. Safari doesn't say then that the field lost
  // its focus, and Chrome does. Nothing can be changed while Solid takes the page away, so it's done right after.
  onCleanup(() => {
    const field = typing;
    if (!field) return;
    stop();
    const value = untrack(() => readNew(field.value));
    if (value !== undefined) queueMicrotask(() => take(value));
  });
  return {
    get value() {
      return typed() ?? text();
    },
    onInput({ currentTarget }: { readonly currentTarget: HTMLInputElement }) {
      if (typing) setTyped(currentTarget.value);
    },
    onFocus({ currentTarget }: { readonly currentTarget: HTMLInputElement }) {
      typing = currentTarget;
      document.addEventListener("pointerdown", leave, true);
      before = text();
      currentTarget.value = before;
      setTyped(before);
      currentTarget.select();
      document.addEventListener("selectionchange", selectAgain);
    },
    // A keyboard on the screen doesn't always say which key it was, but always that something is about to change.
    onBeforeInput: keepCursor,
    onKeyDown({ key, currentTarget }: { readonly key: string; readonly currentTarget: HTMLInputElement }) {
      keepCursor();
      if (key === "Enter") currentTarget.blur();
    },
    onBlur({ currentTarget }: { readonly currentTarget: HTMLInputElement }) {
      if (!typing) return;
      stop();
      setTyped(undefined);
      const value = readNew(currentTarget.value);
      if (value === undefined) currentTarget.value = text();
      else take(value);
    },
  };
}
