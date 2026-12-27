import { StopNow } from "../shell/StopNow.tsx";
import styles from "./Companion.module.css";
import { Debug } from "./Debug.tsx";

/** A phone, or a tablet held upright. Its own screens come after 1.0, so for now it shows what there is to know. */
export function Companion() {
  return (
    <main class={styles.companion}>
      <Debug />
      <div class={styles.bottom}>
        <StopNow />
      </div>
    </main>
  );
}
