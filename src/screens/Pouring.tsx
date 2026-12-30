import { Show, type ParentProps } from "solid-js";
import { MainButton } from "../components/NextThing.tsx";
import { useUnits, type Kind } from "../components/units.ts";
import { useDrink } from "../drink/drink.ts";
import { showsWeight } from "../shell/weight-on-page.ts";
import { useStation } from "../station/context.ts";
import { Frame } from "./Frame.tsx";
import styles from "./Pouring.module.css";
import { Message } from "./Message.tsx";
import { Course, Notice, ShotNumbers, SmallNumber } from "./ShotPage.tsx";

interface Props {
  readonly top?: ParentProps["children"];
  readonly chartHeight: number;
}

/** The shot while it runs, with the one before it behind it, and until the last drops have fallen. */
export function Pouring(props: Props) {
  showsWeight();
  const station = useStation();
  const drink = useDrink();
  const units = useUnits();
  const readings = () => station.machine?.readings;
  const target = () => drink.shot?.targetYield ?? drink.recipe.targetYield;
  /** Before the first water, what's on the scale is still the cup. */
  const weight = () => (drink.shot ? drink.shot.weight : 0);
  const yields = () => units.written("weight", target());
  const isDripping = () => drink.stage === "dripping";
  const isUnseen = () => drink.shot?.phase === "unseen";
  /** What nobody would expect of a shot, and what happens now. */
  const warning = () => {
    if (isUnseen()) return `Lost the machine. Stop it there at ${yields()}.`;
    const { cup } = station.guard;
    if (cup === "onScale" || drink.stage === "settling" || isDripping()) return undefined;
    const what = cup === "lifted" ? "Cup off the scale." : "The weight isn't going up.";
    if (station.guard.stopped === "nothingLanded") return `${what} Stopping.`;
    return `${what} Stopping at about ${yields()}.`;
  };
  return (
    <Frame
      top={props.top}
      notices={<Message text={isDripping() ? "Lift the cup when it's done dripping" : undefined} />}
      onward={
        isDripping() ? (
          <div class={styles.onward}>
            <MainButton goesOn onPress={() => drink.open("milk")}>
              Next: Milk
            </MainButton>
          </div>
        ) : undefined
      }
      next={
        <Show
          when={isUnseen()}
          fallback={
            <Show when={drink.stage === "settling"}>
              <p class={styles.settling} role="status">
                Settling
              </p>
            </Show>
          }
        >
          <MainButton onPress={() => drink.accept()}>It's finished</MainButton>
        </Show>
      }
    >
      <ShotNumbers
        weight={weight()}
        seconds={drink.shot?.seconds ?? 0}
        beside={
          <>
            <Measured label="Pressure" line="pressure" value={readings()?.pressure} kind="pressure" />
            <Measured label="Flow" line="flow" value={readings()?.flow} kind="ml/s" />
          </>
        }
      />
      <Course
        height={props.chartHeight}
        shot={drink.shot}
        target={target()}
        notice={<Show when={warning()}>{(text) => <Notice isAlert>{text()}</Notice>}</Show>}
      />
    </Frame>
  );
}

function Measured(props: {
  readonly label: string;
  readonly line: "pressure" | "flow";
  readonly value: number | undefined;
  readonly kind: Kind;
}) {
  const units = useUnits();
  // There's no room for a word without a value, and the top bar says what's wrong.
  return (
    <SmallNumber
      label={props.label}
      line={props.line}
      number={props.value === undefined ? "–" : units.live(props.kind, props.value)}
      kind={props.value === undefined ? "none" : props.kind}
    />
  );
}
