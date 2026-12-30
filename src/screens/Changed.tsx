import { Show, type ParentProps } from "solid-js";
import { Notices } from "../components/Notices.tsx";
import { Pill } from "../components/Pill.tsx";
import { useUnits, type Kind } from "../components/units.ts";
import { UnsavedDot } from "../components/UnsavedDot.tsx";
import { useDrink } from "../drink/drink.ts";
import type { RecipeField } from "../drink/recipe.ts";

const NAMES: Readonly<Record<RecipeField, { readonly name: string; readonly kind: Kind }>> = {
  dose: { name: "Dose", kind: "weight" },
  targetYield: { name: "Yield", kind: "weight" },
  grind: { name: "Grind", kind: "none" },
  temperature: { name: "Temperature", kind: "temperature" },
};

interface Props {
  /** Each has a line of its own, so that nothing moves when one goes. */
  readonly fields: readonly [RecipeField, RecipeField];
  /** Something more important than a change, in the place of the first line. */
  readonly first?: string | undefined;
  /** It goes by itself, so it fades. */
  readonly isLeaving?: boolean;
  /** What only matters when there's nothing else to say. */
  readonly otherwise?: string | undefined;
  /** What can be done about that, at the left. */
  readonly left?: ParentProps["children"];
  /** When the next thing to do is at the right of it. */
  readonly isBeside?: boolean;
}

/** What was changed for this drink, and the way back. */
export function Changed(props: Props) {
  const { recipe } = useDrink();
  const units = useUnits();
  const line = (field: RecipeField) => {
    const was = recipe.was(field);
    if (was === undefined) return undefined;
    const { name, kind } = NAMES[field];
    return (
      <span>
        <UnsavedDot />
        {`${name} changed from ${typeof was === "number" ? units.written(kind, was) : was}`}
      </span>
    );
  };
  const isAnyChanged = () => props.fields.some((field) => recipe.was(field) !== undefined);
  return (
    <Notices
      isBeside={props.isBeside}
      left={props.left}
      lines={[
        <Show
          when={recipe.problem ?? props.first}
          fallback={line(props.fields[0]) ?? (isAnyChanged() ? "" : props.otherwise)}
        >
          {(text) => <b data-leaving={props.isLeaving}>{text()}</b>}
        </Show>,
        line(props.fields[1]),
      ]}
      right={
        <Show when={isAnyChanged()}>
          <Pill onPress={() => recipe.reset(props.fields)}>Reset</Pill>
        </Show>
      }
    />
  );
}
