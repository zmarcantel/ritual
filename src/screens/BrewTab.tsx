import { createSignal, Match, Show, Switch } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { Figure } from "../components/Figure.tsx";
import type { Range } from "../components/range.ts";
import { ShotChart } from "../components/ShotChart.tsx";
import { UnsavedDot } from "../components/UnsavedDot.tsx";
import { Typable } from "../components/Typable.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { useUnits, type Kind } from "../components/units.ts";
import { useCleaning } from "../drink/cleaning.ts";
import { useShelf } from "../drink/shelf.ts";
import { useDrink } from "../drink/drink.ts";
import { DOSES, GRINDS, TEMPERATURES, YIELDS } from "../drink/recipe.ts";
import { usePageWidth } from "../shell/page-width.ts";
import styles from "./BrewTab.module.css";
import { Frame } from "./Frame.tsx";
import { Pouring } from "./Pouring.tsx";
import { ProfileSheet } from "./ProfileSheet.tsx";
import { StoppedEarly } from "./StoppedEarly.tsx";
import { WhatsNext } from "./WhatsNext.tsx";
import { ratioOf, resultOf } from "./words.ts";

/** Only the shot, with everything about it on one page. It's the same shot, and the same settings, as in Drinks. */
export function BrewTab() {
  const drink = useDrink();
  return (
    <Switch fallback={<Ready />}>
      <Match when={["pouring", "settling", "dripping"].includes(drink.stage)}>
        <Pouring chartHeight={350} />
      </Match>
      <Match when={drink.stage === "stoppedEarly"}>
        <StoppedEarly />
      </Match>
    </Switch>
  );
}

function Ready() {
  const units = useUnits();
  const cleaning = useCleaning();
  const drink = useDrink();
  const shelf = useShelf();
  const width = usePageWidth();
  const [isChoosing, setIsChoosing] = createSignal(false);
  const { recipe } = drink;
  const shot = () => drink.shot ?? drink.lastShot;
  const caption = () => {
    const last = shot();
    if (!last) return "Your last shot will be here";
    const grind = last.recipe?.grind;
    return `Last shot${grind === undefined ? "" : `, grind ${grind}`}: ${resultOf(units, last)}`;
  };
  /** Decaid has it as text, and some grinders aren't at a plain number. */
  const grind = () => Number.parseFloat(recipe.grind ?? "") || 0;
  return (
    <>
      <Frame next={<WhatsNext what="espresso" />}>
        <div class={styles.about}>
          <ChoiceButton
            label="Profile"
            name={cleaning.coffeeProfile ?? "Unavailable"}
            detail="Profile"
            icon="brew"
            isLow
            isLocked={!cleaning.coffeeProfile}
            onPress={() => setIsChoosing(true)}
          />
          <Show when={recipe.problem}>{(problem) => <span role="alert">{problem()}</span>}</Show>
        </div>
        <ShotChart width={width()} height={290} shot={shot()} caption={caption()} />
        <div class={styles.settings}>
          <Setting
            label="Dose"
            value={recipe.dose}
            kind="weight"
            range={DOSES}
            was={recipe.was("dose")}
            isUnsaved={recipe.was("dose") !== undefined}
            onChange={(dose) => recipe.change({ dose })}
          />
          <Setting
            label="Grind"
            value={grind()}
            text={recipe.grind ?? "–"}
            kind="none"
            range={{ ...GRINDS, step: shelf.grinder?.grinder.step ?? GRINDS.step }}
            isUnsaved={recipe.was("grind") !== undefined}
            onChange={(value) => recipe.change({ grind: String(value) })}
          />
          <Setting
            label="Yield"
            title={`Yield, ${ratioOf(recipe.dose, recipe.targetYield)}`}
            value={recipe.targetYield}
            kind="weight"
            range={YIELDS}
            was={recipe.was("targetYield")}
            isUnsaved={recipe.was("targetYield") !== undefined}
            onChange={(targetYield) => recipe.change({ targetYield })}
          />
          <Show when={recipe.temperature}>
            {(temperature) => (
              <Setting
                label="Temperature"
                value={temperature()}
                kind="temperature"
                range={TEMPERATURES}
                was={recipe.was("temperature")}
                isUnsaved={recipe.was("temperature") !== undefined}
                onChange={(value) => recipe.change({ temperature: value })}
              />
            )}
          </Show>
        </div>
      </Frame>
      <Show when={isChoosing()}>
        <ProfileSheet onClose={() => setIsChoosing(false)} />
      </Show>
    </>
  );
}

function Setting(props: {
  readonly label: string;
  readonly title?: string;
  readonly value: number;
  /** If it's shown as something else than the number. */
  readonly text?: string;
  readonly kind: Kind;
  readonly range: Range;
  readonly was?: number | undefined;
  readonly isUnsaved: boolean;
  readonly onChange: (value: number) => void;
}) {
  const units = useUnits();
  return (
    <div class={styles.setting}>
      <small>
        {props.title ?? props.label}
        <Show when={props.isUnsaved}>
          <UnsavedDot />
        </Show>
      </small>
      <Typable {...props} size={38}>
        <Figure number={props.text ?? units.number(props.kind, props.value)} kind={props.kind} size={38} />
      </Typable>
      <Stepper
        label={props.label}
        value={props.value}
        kind={props.kind}
        range={props.range}
        was={props.was}
        onChange={(value) => props.onChange(value)}
      />
    </div>
  );
}
