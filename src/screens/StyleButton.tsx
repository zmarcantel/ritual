import { createSignal, For, Show } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { Pill } from "../components/Pill.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { useUnits } from "../components/units.ts";
import { useShelf } from "../drink/shelf.ts";
import { useKitchen } from "../kitchen/kitchen.ts";
import { chosenStyle, withoutStyle, withStyle, type Style, type StyleId } from "../kitchen/tweaks.ts";
import styles from "./StyleButton.module.css";
import { StyleForm } from "./StyleForm.tsx";
import { styleInWords } from "./style-words.ts";
import { useKindOf } from "./kind-of.ts";

export const AS_USUAL = "As Usual";

/** What's different this time, such as "Extra Hot", and the way to another. It goes with any drink. */
export function StyleButton() {
  const kitchen = useKitchen();
  const [isOpen, setIsOpen] = createSignal(false);
  return (
    <>
      <ChoiceButton
        label="Style"
        name={chosenStyle(kitchen.drinkStyles.now)?.name ?? AS_USUAL}
        detail="Style"
        icon="sliders"
        onPress={() => setIsOpen(true)}
      />
      <Show when={isOpen()}>
        <StylePicker onClose={() => setIsOpen(false)} />
      </Show>
    </>
  );
}

function StylePicker(props: { readonly onClose: () => void }) {
  const kindOf = useKindOf();
  const units = useUnits();
  const kitchen = useKitchen();
  const shelf = useShelf();
  const chosen = () => chosenStyle(kitchen.drinkStyles.now);
  const [open, setOpen] = createSignal<"list" | "new" | "edit">("list");
  const edited = () => (open() === "edit" ? chosen() : undefined);
  function choose(id: StyleId | undefined): void {
    kitchen.drinkStyles.change((now) => ({ ...now, chosen: id }));
    props.onClose();
  }
  function save(style: Style): void {
    kitchen.drinkStyles.change((now) => ({ ...withStyle(now, style), chosen: style.id }));
    // One that was on already is in the machine as it was before.
    if (edited()) shelf.makeAgain();
    props.onClose();
  }
  return (
    <Show
      when={open() === "list"}
      fallback={
        <StyleForm
          style={edited()}
          changes={edited()?.changes}
          onBack={() => setOpen("list")}
          onSave={save}
          onRemove={(id) => {
            kitchen.drinkStyles.change((now) => withoutStyle(now, id));
            setOpen("list");
          }}
        />
      }
    >
      <Sheet
        title="Style"
        onClose={() => props.onClose()}
        tools={
          <div class={styles.tools}>
            <Show when={chosen()}>{(style) => <Pill onPress={() => setOpen("edit")}>Edit {style().name}</Pill>}</Show>
            <Pill onPress={() => setOpen("new")}>Add a style</Pill>
          </div>
        }
      >
        <SheetRow
          name={AS_USUAL}
          detail="Nothing different"
          isChosen={chosen() === undefined}
          onPress={() => choose(undefined)}
        />
        <For each={kitchen.drinkStyles.now.all} keyed={({ id }) => id}>
          {(style) => (
            <SheetRow
              name={style().name}
              detail={styleInWords(style().changes, units, kindOf)}
              isChosen={style().id === chosen()?.id}
              onPress={() => choose(style().id)}
            />
          )}
        </For>
      </Sheet>
    </Show>
  );
}
