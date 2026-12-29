import { onCleanup, untrack } from "solid-js";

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
  // Safari leaves the keyboard open when a button is tapped, and that button may need what was typed, such as Save.
  const leave = ({ target }: PointerEvent) => target !== typing && typing?.blur();
  function stop(): void {
    typing = undefined;
    document.removeEventListener("pointerdown", leave, true);
  }
  // The page can change under the keyboard, when a shot starts at the group head. Safari doesn't say then that the field lost
  // its focus, and Chrome does. Nothing can be changed while Solid takes the page away, so it's done right after.
  onCleanup(() => {
    const field = typing;
    if (!field) return;
    stop();
    const value = untrack(() => read(field.value));
    if (value !== undefined) queueMicrotask(() => take(value));
  });
  return {
    onFocus({ currentTarget }: { readonly currentTarget: HTMLInputElement }) {
      typing = currentTarget;
      document.addEventListener("pointerdown", leave, true);
      currentTarget.value = text();
      currentTarget.select();
    },
    onKeyDown({ key, currentTarget }: { readonly key: string; readonly currentTarget: HTMLInputElement }) {
      if (key === "Enter") currentTarget.blur();
    },
    onBlur({ currentTarget }: { readonly currentTarget: HTMLInputElement }) {
      if (!typing) return;
      stop();
      const value = read(currentTarget.value);
      if (value === undefined) currentTarget.value = text();
      else take(value);
    },
  };
}
