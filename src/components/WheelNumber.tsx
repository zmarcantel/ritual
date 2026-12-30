import { createSignal, Show, type ParentProps } from "solid-js";
import { Portal } from "@solidjs/web";
import { LOWEST, Panel, PANEL_HEIGHT, PANEL_WIDTH, type Place } from "./Panel.tsx";
import type { Setting } from "./Stepper.tsx";
import type { WheelKind } from "./wheel-parts.ts";
import { Wheels } from "./Wheels.tsx";
import styles from "./WheelNumber.module.css";

interface Props extends ParentProps<Setting> {
  readonly wheels: WheelKind;
}

interface Opened {
  readonly place: Place;
  readonly shell: HTMLElement;
  readonly tone: string;
}

/** At least this far from the sides of the shell, which is where its tabs are. */
const TABS = 118;

/** Over the number, as far as there's room. */
function openOver(number: HTMLElement, height: number): Opened {
  // The showcase has no shell.
  const shell = number.closest<HTMLElement>("[data-shell]") ?? document.body;
  const around = shell.getBoundingClientRect();
  const it = number.getBoundingClientRect();
  // The shell is scaled, and the panel is placed inside it, from before that.
  const scale = around.width / shell.offsetWidth || 1;
  const middle = (it.left + it.width / 2 - around.left) / scale;
  const center = (it.top + it.height / 2 - around.top) / scale;
  const lowest = shell === document.body ? Infinity : LOWEST - height;
  return {
    place: {
      left: Math.max(TABS, Math.min(middle - PANEL_WIDTH / 2, around.width / scale - TABS - PANEL_WIDTH)),
      top: Math.max(12, Math.min(center - height / 2, lowest)),
    },
    shell,
    tone: getComputedStyle(number).getPropertyValue("--tone"),
  };
}

/** A time that opens a panel with wheels when it's tapped. It can look like anything. */
export function WheelNumber(props: Props) {
  let number!: HTMLButtonElement;
  const [opened, setOpened] = createSignal<Opened>();
  /** A time of day is a setting that's kept at once, so there's nothing that it was. */
  const height = () => (props.wheels === "timeOfDay" ? "wheelsOnly" : "wheels");
  return (
    <>
      <button
        type="button"
        class={styles.number}
        ref={number}
        aria-haspopup="dialog"
        aria-label={`${props.label}: ${props.write?.(props.value) ?? props.value}. Change`}
        onClick={() => setOpened(openOver(number, PANEL_HEIGHT[height()]))}
      >
        {props.children}
      </button>
      {/* A dial has a place of its own on the page, and the panel would be in that. */}
      <Show when={opened()}>
        {(at) => (
          <Portal mount={at().shell}>
            <div class={styles.toned} style={{ "--tone": at().tone }}>
              <Panel {...props} place={at().place} height={height()} onClose={() => setOpened(undefined)}>
                <Wheels
                  kind={props.wheels}
                  label={props.label}
                  value={props.value}
                  range={props.range}
                  onChange={(value) => props.onChange(value)}
                />
              </Panel>
            </div>
          </Portal>
        )}
      </Show>
    </>
  );
}
