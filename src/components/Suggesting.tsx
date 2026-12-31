import { Search } from "@kobalte/core/search";
import { createMemo, createSignal, flush } from "solid-js";
import styles from "./Suggesting.module.css";

/** Finds what somebody may be typing. What's returned is shown as it is. */
export type Suggest = (typed: string) => readonly string[];

interface Props {
  readonly value: string;
  readonly suggest: Suggest;
  /** With commas between them, and each is suggested by itself. */
  readonly isList: boolean;
  /** Then they're there before anybody types, for a few that somebody may not know. */
  readonly opensAtOnce: boolean;
  readonly isLong: boolean;
  readonly maxLength: number;
  readonly placeholder: string | undefined;
  readonly onInput: (value: string) => void;
}

/**
 * A field with a list below it of what may be meant. Anything else can be typed too. The list and the keys are Kobalte's, and what's in it is up
 * to `suggest`. Only this file knows Kobalte.
 */
export function Suggesting(props: Props) {
  let field!: HTMLElement;
  let isOpen = false;
  const [place, setPlace] = createSignal<HTMLElement>();
  /** What was typed before the part that's being typed now. */
  const before = () => (props.isList ? props.value.slice(0, props.value.lastIndexOf(",") + 1) : "");
  const options = createMemo(() => {
    const had = before()
      .split(",")
      .map((part) => part.trim().toLowerCase());
    return props.suggest(props.value.slice(before().length).trim()).filter((each) => !had.includes(each.toLowerCase()));
  });
  return (
    <Search<string>
      class={styles.around}
      options={[...options()]}
      // An empty list would still cover what's below the field.
      allowsEmptyCollection={false}
      triggerMode={props.opensAtOnce ? "focus" : "input"}
      gutter={6}
      onOpenChange={(now) => {
        isOpen = now;
        // The page is scaled, and the list has to be too, so it can't be in the body. In a sheet, a screen reader only knows what's in there.
        if (now)
          setPlace(
            field.closest<HTMLElement>("[role=dialog]") ?? field.closest<HTMLElement>("[data-shell]") ?? document.body,
          );
      }}
      onChange={(chosen) => {
        if (chosen !== null) props.onInput(before() === "" ? chosen : `${before()} ${chosen}`);
      }}
      itemComponent={(its) => (
        <Search.Item item={its.item} class={styles.item}>
          <Search.ItemLabel>{its.item.rawValue}</Search.ItemLabel>
        </Search.Item>
      )}
    >
      <Search.Control>
        <div class={styles.around} ref={(element) => (field = element)}>
          <Search.Input
            as={props.isLong ? "textarea" : "input"}
            maxlength={props.maxLength}
            placeholder={props.placeholder}
            // Kobalte has a text of its own, which it clears with Escape. This one is what counts.
            value={props.value}
            onInput={(event: InputEvent & { readonly currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
              props.onInput(event.currentTarget.value);
              // Kobalte looks right after this whether there's anything to show.
              flush();
            }}
            onKeyDown={(event: KeyboardEvent) => {
              // It closes the list, and not the sheet with the form.
              if (event.key === "Escape" && isOpen) event.stopPropagation();
            }}
          />
        </div>
      </Search.Control>
      <Search.Portal mount={place()}>
        <Search.Content class={styles.list}>
          <Search.Listbox />
        </Search.Content>
      </Search.Portal>
    </Search>
  );
}
