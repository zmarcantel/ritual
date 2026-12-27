import { createSignal, For, Show, untrack } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Strip } from "../components/Strip.tsx";
import { useShelf } from "../drink/shelf.ts";
import { useStation } from "../station/context.ts";
import { toDecaid, withDecaid, type DecaidFields, type GrinderRecord } from "../station/grinder.ts";
import { isMaking } from "../station/machine-state.ts";
import { Form, FormLine } from "./Form.tsx";
import styles from "./SettleGrinder.module.css";
import { grinderName } from "./words.ts";

/**
 * For a grinder's record that another app changed: only a person knows which is right. It opens by itself once, unlike any
 * other sheet, and after that this strip stays until it's settled. Neither keeps anybody from making coffee.
 */
export function SettleGrinder() {
  const station = useStation();
  const shelf = useShelf();
  const [isOpen, setIsOpen] = createSignal(false);
  /** Never over something that the machine is doing. */
  const isFree = () => {
    const state = station.machine?.readings?.state;
    return state === undefined || !isMaking(state);
  };
  function close(): void {
    setIsOpen(false);
    shelf.settleLater();
  }
  return (
    <Show when={shelf.unsettled}>
      {(grinder) => (
        <>
          <Strip actions={<Pill onPress={() => setIsOpen(true)}>Check it</Pill>}>
            Another app changed your {grinderName(grinder())}.
          </Strip>
          <Show when={isFree() && (isOpen() || shelf.asksToSettle)}>
            <Which grinder={grinder()} onClose={close} />
          </Show>
        </>
      )}
    </Show>
  );
}

type Field = keyof DecaidFields;
const NAMES: Readonly<Record<Field, string>> = {
  model: "Model",
  burrs: "Burrs",
  burrSize: "Size",
  burrType: "Shape",
  settingSmallStep: "Step",
};
type Side = "ours" | "theirs";

function Which(props: { readonly grinder: GrinderRecord; readonly onClose: () => void }) {
  const station = useStation();
  // Decaid is asked every so often, and a choice shouldn't change under somebody's finger.
  const { id, ours, theirs, fields } = untrack(() => {
    const { grinder } = props;
    const changed = grinder.changedElsewhere ?? {};
    return { id: grinder.id, ours: grinder, theirs: changed, fields: Object.keys(changed) as Field[] };
  });
  const [picked, setPicked] = createSignal<{ readonly [Name in Field]?: Side }>({});
  const saving = createCommand(async () => {
    const sides = untrack(picked);
    const wanted = Object.fromEntries(Object.entries(theirs).filter(([field]) => sides[field as Field] === "theirs"));
    const result = await station.grinder.change(id, withDecaid(ours, wanted));
    if (result.type === "done") props.onClose();
    return result;
  });
  return (
    <Sheet
      title={`Your ${grinderName(ours)} was changed`}
      onClose={() => props.onClose()}
      actions={
        <>
          <Show when={saving.problem()}>
            {(problem) => (
              <span class={styles.problem} role="alert">
                {problem()}
              </span>
            )}
          </Show>
          <Pill onPress={() => props.onClose()}>Later</Pill>
          <Pill isMain isDisabled={fields.some((field) => !picked()[field]) || saving.isBusy()} onPress={saving.run}>
            Save
          </Pill>
        </>
      }
    >
      <Form>
        <p>Another app changed it. Which is right?</p>
        <For each={fields}>
          {(field) => (
            <FormLine>
              {NAMES[field]}
              <Segments<Side>
                label={NAMES[field]}
                choices={[
                  { value: "ours", name: valueText(field, toDecaid(ours)[field]) },
                  { value: "theirs", name: valueText(field, theirs[field] ?? null) },
                ]}
                chosen={picked()[field]}
                onChoose={(side) => setPicked((now) => ({ ...now, [field]: side }))}
              />
            </FormLine>
          )}
        </For>
      </Form>
    </Sheet>
  );
}

const valueText = (field: Field, value: string | number | null): string =>
  value === null ? "Nothing" : field === "burrSize" ? `${value}mm` : String(value);
