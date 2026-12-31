import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { useUnits } from "../components/units.ts";
import { useStation } from "../station/context.ts";
import type { FillReason } from "./fill-notice.ts";
import styles from "./FillSheet.module.css";

const WORDS: Readonly<Record<FillReason, { readonly title: string; readonly what: string }>> = {
  beforeSleep: { title: "Water will be low at next wake", what: "Fill the tank now, or before the first drink." },
  afterWake: { title: "Water is low", what: "You may have to refill soon." },
};

/** That the tank should be filled. It goes by itself once it is. */
export function FillSheet(props: { readonly reason: FillReason; readonly onClose: () => void }) {
  const station = useStation();
  const units = useUnits();
  const words = () => WORDS[props.reason];
  const left = () => units.written("tank", station.machine?.water?.level ?? 0);
  return (
    <Sheet
      title={words().title}
      sign="water"
      onClose={() => props.onClose()}
      actions={
        <Pill isMain onPress={() => props.onClose()}>
          OK
        </Pill>
      }
    >
      <p class={styles.words} role="status">
        {left()} left. {words().what}
      </p>
    </Sheet>
  );
}
