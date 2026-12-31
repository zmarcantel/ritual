import { createMemo } from "solid-js";
import qrcode from "qrcode-generator";
import styles from "./QrCode.module.css";

interface Props {
  /** What a camera finds in it. */
  readonly text: string;
  readonly label: string;
}

/** Always dark on white, also at night: not every camera can read it the other way around. */
export function QrCode(props: Props) {
  const code = createMemo(() => {
    // As small as it can be, and still readable with a seventh of it covered.
    const made = qrcode(0, "M");
    made.addData(props.text);
    made.make();
    const size = made.getModuleCount();
    const all = Array.from({ length: size * size }, (_, index) => [index % size, Math.floor(index / size)] as const);
    const dark = all.filter(([x, y]) => made.isDark(y, x));
    return { size, path: dark.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("") };
  });
  return (
    <div class={styles.code} role="img" aria-label={props.label} data-text={props.text}>
      <svg viewBox={`0 0 ${code().size} ${code().size}`} shape-rendering="crispEdges">
        <path d={code().path} />
      </svg>
    </div>
  );
}
