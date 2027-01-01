import { createEffect, createMemo, createUniqueId, For, Show } from "solid-js";
import type { ArtShape, BagLook, Label, PackageShape, Point } from "../station/bag-look.ts";
import { across, down, FRONT, linesOf, tidied, type Line } from "./bag-layout.ts";
import styles from "./BagPicture.module.css";
import { canWrite, FACES, loadLettering, measure } from "./lettering.ts";

interface Props {
  readonly look: BagLook;
  /** What's written in the place of each. */
  readonly brand: string;
  readonly name: string;
  readonly width: number;
}

const VIEW = { width: 94, height: 110 };
/** As high as a picture of this width is, for where there's none. */
export const heightFor = (width: number): number => Math.round((width * VIEW.height) / VIEW.width);

const OUTLINES: Readonly<Record<PackageShape, string>> = {
  bag: "M6 2H88Q91 2 91 5L92 102Q92 108 86 108H8Q2 108 2 102L3 5Q3 2 6 2Z",
  box: "M4 2H90Q92 2 92 4V106Q92 108 90 108H4Q2 108 2 106V4Q2 2 4 2Z",
  tin: "M8 2H86Q92 2 92 8V100Q92 108 84 108H10Q2 108 2 100V8Q2 2 8 2Z",
};

/** Roughly as an eye sees it, from 0 to 1. */
function lightnessOf(color: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255);
  return 0.3 * red + 0.59 * green + 0.11 * blue;
}

function isOn({ left, top, width, height }: Label, shape: ArtShape): boolean {
  const mean = (at: 0 | 1, points: readonly Point[]) =>
    points.reduce((sum, point) => sum + point[at], 0) / points.length;
  const [x, y] =
    shape.shape === "ellipse"
      ? [shape.left + shape.width / 2, shape.top + shape.height / 2]
      : [mean(0, shape.points), mean(1, shape.points)];
  return x > left && x < left + width && y > top && y < top + height;
}

/**
 * A coffee's bag in flat shapes, drawn from what an AI said about it. The package and the fonts are Ritual's own, so that they all look like
 * one set. The coffee's name is always beside it, so a screen reader skips it.
 */
export function BagPicture(props: Props) {
  const clip = createUniqueId();
  const tidy = createMemo(() => tidied(props.look));
  const shade = () => (lightnessOf(props.look.color) > 0.5 ? "#000000" : "#ffffff");
  // An illustration is behind a sticker, unless it's on it.
  const art = (isOnLabel: boolean) =>
    props.look.art.filter((shape) => (props.look.label ? isOn(props.look.label, shape) : false) === isOnLabel);
  createEffect(
    () => [props.look.brand?.lettering, props.look.name?.lettering],
    (all) => {
      for (const lettering of all) if (lettering) loadLettering(lettering);
    },
  );
  const lines = createMemo((): readonly Line[] => {
    const { brand, name } = tidy();
    return [
      ...(brand && canWrite(brand.lettering) ? linesOf(brand, props.brand, brand.direction === "up", measure) : []),
      ...(name && canWrite(name.lettering) ? linesOf(name, props.name, false, measure) : []),
    ];
  });
  return (
    <svg
      class={styles.bag}
      width={props.width}
      height={heightFor(props.width)}
      viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
      aria-hidden="true"
    >
      <clipPath id={clip}>
        <path d={OUTLINES[props.look.shape]} />
      </clipPath>
      <g clip-path={`url(#${clip})`}>
        <rect width={VIEW.width} height={VIEW.height} fill={props.look.color} />
        <For each={props.look.areas}>{(area) => <Polygon color={area.color} points={area.points} />}</For>
        <Folds of={props.look.shape} color={shade()} />
        <For each={art(false)}>{(shape) => <Art shape={shape} />}</For>
        <Show when={tidy().label}>{(label) => <Sticker label={label()} />}</Show>
        <For each={art(true)}>{(shape) => <Art shape={shape} />}</For>
        <For each={lines()}>
          {(line) => (
            <text
              x={line.x}
              y={line.y}
              transform={line.isUp ? `rotate(-90 ${line.x} ${line.y})` : undefined}
              text-anchor="middle"
              font-family={FACES[line.lettering].family}
              font-weight={FACES[line.lettering].weight}
              font-size={String(line.size)}
              fill={line.color}
            >
              {line.text}
            </text>
          )}
        </For>
      </g>
      <path class={styles.edge} d={OUTLINES[props.look.shape]} />
    </svg>
  );
}

/** What makes it a bag, a box or a tin. */
function Folds(props: { readonly of: PackageShape; readonly color: string }) {
  return (
    <g fill={props.color} fill-opacity="0.1">
      <Show when={props.of === "bag"}>
        <rect width={VIEW.width} height="12" />
        <rect y="15" width={VIEW.width} height="1.6" />
      </Show>
      <Show when={props.of === "box"}>
        <rect x="87" width="7" height={VIEW.height} />
      </Show>
      <Show when={props.of === "tin"}>
        <rect width={VIEW.width} height="13" />
        <rect y="102" width={VIEW.width} height="8" />
      </Show>
    </g>
  );
}

const pointsOf = (points: readonly Point[]) => points.map(([x, y]) => `${across(x)},${down(y)}`).join(" ");
function Polygon(props: { readonly color: string; readonly points: readonly Point[] }) {
  return (
    <polygon
      points={pointsOf(props.points)}
      fill={props.color}
      stroke={props.color}
      stroke-width="2"
      stroke-linejoin="round"
    />
  );
}
function Art(props: { readonly shape: ArtShape }) {
  const polygon = () => (props.shape.shape === "polygon" ? props.shape : undefined);
  const ellipse = () => (props.shape.shape === "ellipse" ? props.shape : undefined);
  return (
    <>
      <Show when={polygon()}>{(shape) => <Polygon color={shape().color} points={shape().points} />}</Show>
      <Show when={ellipse()}>
        {(shape) => (
          <ellipse
            cx={across(shape().left + shape().width / 2)}
            cy={down(shape().top + shape().height / 2)}
            rx={(shape().width * FRONT.width) / 200}
            ry={(shape().height * FRONT.height) / 200}
            fill={shape().color}
          />
        )}
      </Show>
    </>
  );
}

function Sticker(props: { readonly label: Label }) {
  return <path d={outlineOf(props.label)} fill={props.label.color} />;
}
function outlineOf(label: Label): string {
  const [left, top] = [across(label.left), down(label.top)];
  const [width, height] = [(label.width * FRONT.width) / 100, (label.height * FRONT.height) / 100];
  const [right, bottom] = [left + width, top + height];
  const corner = Math.min(3, width / 2, height / 2);
  // The same path for each, with other corners at the top.
  const most = { rectangle: corner, arch: Math.min(width * 0.45, height * 0.8), circle: width / 2 }[label.shape];
  if (label.shape === "circle") {
    return `M${left} ${top + most}A${most} ${most} 0 0 1 ${right} ${top + most}A${most} ${most} 0 0 1 ${left} ${top + most}Z`;
  }
  return [
    `M${left} ${bottom - corner}V${top + most}Q${left} ${top} ${left + most} ${top}H${right - most}`,
    `Q${right} ${top} ${right} ${top + most}V${bottom - corner}Q${right} ${bottom} ${right - corner} ${bottom}`,
    `H${left + corner}Q${left} ${bottom} ${left} ${bottom - corner}Z`,
  ].join("");
}
