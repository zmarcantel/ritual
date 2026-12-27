import { For } from "solid-js";
import { colors, type Theme } from "./pictures";
import styles from "./design.module.css";

const THEMES: readonly Theme[] = ["dark", "light"];

function colorOf(theme: Theme, name: string): string {
  const color = colors[theme][name];
  if (color === undefined) throw new Error(`The prototype has no color called "${name}".`);
  return color;
}

/** How bright a color is, from 0 to 1, as WCAG counts it. */
function luminance(color: string): number {
  const short = /^#(.)(.)(.)$/.exec(color);
  const hex = short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : color;
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [dark = 0, light = 0] = [luminance(one), luminance(other)].toSorted((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

/** Colors of the prototype by name, in both themes, with their contrast against the page. */
export function Colors(props: { uses: Readonly<Record<string, string>> }) {
  return (
    <div class={styles.colors}>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Dark</th>
            <th>Light</th>
            <th>Used for</th>
          </tr>
        </thead>
        <tbody>
          <For each={Object.entries(props.uses)}>
            {([name, use]) => (
              <tr>
                <td>
                  <code>{name}</code>
                </td>
                <For each={THEMES}>
                  {(theme) => (
                    <td>
                      <span class={styles.swatch} style={{ background: colorOf(theme, name) }} />
                      <code>{colorOf(theme, name)}</code>
                      <small>{contrast(colorOf(theme, name), colorOf(theme, "page")).toFixed(1)}</small>
                    </td>
                  )}
                </For>
                <td>{use}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}
