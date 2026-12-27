import { createSignal, Show } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { GrindField } from "../components/GrindField.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { useDrink } from "../drink/drink.ts";
import { DOSES, GRINDS } from "../drink/recipe.ts";
import { useStation } from "../station/context.ts";
import { Changed } from "./Changed.tsx";
import { DrinkSteps } from "./DrinkSteps.tsx";
import { Frame } from "./Frame.tsx";
import { ProfileSheet } from "./ProfileSheet.tsx";
import styles from "./Setup.module.css";
import { WeighingRing } from "./WeighingRing.tsx";

/** Weighing and grinding, which people do as one. */
export function Setup() {
  const station = useStation();
  const drink = useDrink();
  const { recipe } = drink;
  const [isChoosing, setIsChoosing] = createSignal(false);
  return (
    <>
      <Frame
        top={<DrinkSteps />}
        notices={
          <Changed fields={["dose", "grind"]} first={drink.hasOldPuck ? "Knock out the old puck." : undefined} />
        }
        next={<MainButton onPress={() => drink.open("brew")}>Next: Brew</MainButton>}
      >
        <div class={styles.columns}>
          <div class={styles.column}>
            <WeighingRing label="Dose" target={recipe.dose} />
            <Stepper
              label="Dose"
              value={recipe.dose}
              unit="g"
              range={DOSES}
              showsValue
              onChange={(dose) => recipe.change({ dose })}
            />
          </div>
          <ChoiceButton
            label="Profile"
            name={station.machine?.profile?.title ?? "Unavailable"}
            detail="Profile"
            icon="brew"
            isLocked={!station.machine?.profile}
            onPress={() => setIsChoosing(true)}
          />
          <div class={styles.column}>
            <div class={styles.label}>Grind</div>
            <GrindField value={recipe.grind} range={GRINDS} onChange={(grind) => recipe.change({ grind })} />
          </div>
        </div>
      </Frame>
      <Show when={isChoosing()}>
        <ProfileSheet onClose={() => setIsChoosing(false)} />
      </Show>
    </>
  );
}
