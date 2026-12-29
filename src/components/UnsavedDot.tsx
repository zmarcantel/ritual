import styles from "./UnsavedDot.module.css";

/** Beside the name of something that was changed and isn't saved. Never beside its number, which it would seem to be a part of. */
export const UnsavedDot = () => <span class={styles.dot} role="img" aria-label="not saved" />;
