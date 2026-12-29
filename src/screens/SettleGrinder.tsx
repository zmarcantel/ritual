import { createSignal, Show, untrack } from "solid-js";
import { Comparison } from "../components/Comparison.tsx";
import { Pill } from "../components/Pill.tsx";
import { Strip } from "../components/Strip.tsx";
import { useShelf } from "../drink/shelf.ts";
import { useStation } from "../station/context.ts";
import { toDecaid, withDecaid, type DecaidFields, type GrinderRecord } from "../station/grinder.ts";
import { isMaking } from "../station/machine-state.ts";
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
          <Strip actions={<Pill onPress={() => setIsOpen(true)}>See changes</Pill>}>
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

function Which(props: { readonly grinder: GrinderRecord; readonly onClose: () => void }) {
  const station = useStation();
  // Decaid is asked every so often, and a choice shouldn't change under somebody's finger.
  const { id, ours, theirs } = untrack(() => {
    const { grinder } = props;
    return { id: grinder.id, ours: grinder, theirs: grinder.changedElsewhere ?? {} };
  });
  return (
    <Comparison
      title={grinderName(ours)}
      differences={(Object.keys(theirs) as Field[]).map((field) => ({
        name: NAMES[field],
        ritual: valueText(field, toDecaid(ours)[field]),
        other: valueText(field, theirs[field] ?? null),
      }))}
      use={(side) => station.grinder.change(id, side === "ritual" ? ours : withDecaid(ours, theirs))}
      onClose={() => props.onClose()}
    />
  );
}

const valueText = (field: Field, value: string | number | null): string =>
  value === null ? "Nothing" : field === "burrSize" ? `${value}mm` : String(value);
