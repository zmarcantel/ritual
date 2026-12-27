import type { Tab } from "../shell/tabs.ts";
import styles from "./ComingTab.module.css";

/** A tab whose screen isn't made yet. */
export function ComingTab(props: { readonly tab: Tab }) {
  return (
    <>
      <h1 class={styles.title}>{props.tab.name}</h1>
      <p class={styles.soon}>This isn't made yet.</p>
    </>
  );
}
