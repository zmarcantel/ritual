import { createSignal } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TextField } from "../components/TextField.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import { newId } from "../kitchen/new-id.ts";
import { chosenTea, FIRST_TEAS } from "../kitchen/teas.ts";
import { Form, FormCaption } from "./Form.tsx";

/** A name, and the tea it's most like. The rest can be changed on the tab. */
export function AddTea(props: { readonly onClose: () => void }) {
  const { teas } = useKitchen();
  const [name, setName] = createSignal("");
  const [like, setLike] = createSignal(FIRST_TEAS.find(({ id }) => id === chosenTea(teas.now).id)?.id ?? "green");
  function add(): void {
    const start = FIRST_TEAS.find(({ id }) => id === like());
    if (!start) return;
    const tea = { ...start, id: newId(), name: name().trim(), isOwn: true };
    teas.change((now) => ({ chosen: tea.id, all: [...now.all, tea] }));
    props.onClose();
  }
  return (
    <Sheet
      title="Add a tea"
      onClose={() => props.onClose()}
      actions={
        <>
          <Pill onPress={() => props.onClose()}>Cancel</Pill>
          <Pill isMain isDisabled={name().trim() === ""} onPress={add}>
            Add
          </Pill>
        </>
      }
    >
      <Form>
        <TextField label="Name" placeholder="Sencha" value={name()} onInput={setName} />
        <FormCaption>Start with the settings of</FormCaption>
        <div>
          <Segments
            label="Start with the settings of"
            choices={FIRST_TEAS.map(({ id, name: called }) => ({ value: id, name: called }))}
            chosen={like()}
            onChoose={setLike}
          />
        </div>
      </Form>
    </Sheet>
  );
}
