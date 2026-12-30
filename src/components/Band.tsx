import { createEffect, createMemo, Match, Show, Switch, untrack, type ParentProps } from "solid-js";
import { flashLight, isStill } from "../theme/motion.ts";
import styles from "./Band.module.css";
import { useUnits, type Kind } from "./units.ts";
import { createOpenWater, createSloshing } from "./waves.ts";
import { WavyFill } from "./WavyFill.tsx";

/** What the band fills with. Beans have a flat edge, and what's liquid has waves. */
export type Filling = "beans" | "milk" | "steam";

/** `right` at the target, `done` once nothing more comes: then the color steps back. */
export type BandState = "filling" | "right" | "done";

interface Props extends ParentProps {
  readonly filling: Filling;
  readonly width: number;
  readonly height: number;
  /** As it's to be shown. */
  readonly number: string;
  readonly kind: Kind;
  /** Below the number, such as "5.6g to go". */
  readonly below?: string | undefined;
  /** How far it's filled, from 0 to 1. The target is at its right end. */
  readonly part: number;
  /** How much of the spill shows, from 0 to 1, when it's too much. */
  readonly over?: number;
  readonly state?: BandState;
  /** Counts up with each flash that there's to be. */
  readonly flashes?: number;
  /** When it flashes. With reduced motion it stays light all along instead. */
  readonly isLit?: boolean;
}

/** How far the spill sticks out at the most, and how much of it is under the band's round corner, in px. */
const SPILL = 64;
const UNDER = 40;
/** From here on, a fill is behind all of the words, so they don't have to be cut along its edge. */
const BEHIND_WORDS = 390;
/** How fast each fills for the highest waves, in px/s. */
const FASTEST = { milk: 160, steam: 32 } as const;

/** A number on its way to a target, as a wide band that fills up to its right end, and spills out of it when it's too much. */
export function Band(props: Props) {
  let light!: HTMLDivElement;
  const units = useUnits();
  const to = () => props.width * Math.max(0, Math.min(1, props.part));
  const state = () => props.state ?? "filling";
  const look = () => (props.height < 120 ? "lowest" : props.height < 220 ? "low" : undefined);
  const isCovered = createMemo(() => state() !== "filling" || to() >= Math.min(props.width, BEHIND_WORDS));
  const over = () => Math.max(0, Math.min(1, props.over ?? 0));
  const words = () => (
    <div class={styles.words}>
      <span class={styles.number}>
        {props.number}
        <small>{units.name(props.kind)}</small>
      </span>
      <Show when={props.below}>{(text) => <span class={styles.below}>{text()}</span>}</Show>
    </div>
  );
  const height = untrack(() => props.height);
  const openWater = createOpenWater(height);
  const sloshing = createSloshing(height);
  const liquid = () => (props.filling === "beans" ? undefined : props.filling);
  createEffect(
    () => props.flashes ?? 0,
    (now, before) => {
      if (before !== undefined && now > before && !isStill()) flashLight(light);
    },
  );
  return (
    <div
      class={styles.band}
      data-filling={props.filling}
      data-state={state()}
      data-look={look()}
      style={{ width: `${props.width}px`, height: `${props.height}px` }}
    >
      <div
        class={styles.spill}
        data-there={over() > 0}
        style={{ width: `${SPILL + UNDER}px`, transform: `translateX(${over() * SPILL - SPILL}px)` }}
      />
      <div class={styles.box}>
        {words()}
        <div class={[styles.fill, styles.colors]} aria-hidden="true">
          <Switch>
            <Match when={liquid()}>
              {(kind) => (
                <WavyFill
                  width={props.width}
                  height={props.height}
                  to={to()}
                  waves={kind() === "milk" ? openWater : sloshing}
                  fastest={FASTEST[kind()]}
                  words={isCovered() ? undefined : words}
                />
              )}
            </Match>
            <Match when={props.filling === "beans"}>
              <div class={styles.flat} style={{ transform: `translateX(${to() - props.width}px)` }}>
                <div class={styles.back} style={{ transform: `translateX(${props.width - to()}px)` }}>
                  <Show when={!isCovered()}>{words()}</Show>
                </div>
              </div>
            </Match>
          </Switch>
        </div>
        <div class={styles.right} />
        <Show when={isCovered()}>
          <div class={styles.fill} aria-hidden="true">
            {words()}
          </div>
        </Show>
        {/* With words of its own, because those on a dark color can't be read on a light one. */}
        <div class={styles.light} data-lit={props.isLit} ref={light} aria-hidden="true">
          {words()}
        </div>
        <div class={styles.beside}>{props.children}</div>
      </div>
    </div>
  );
}
