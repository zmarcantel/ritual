import styles from "./design.module.css";

const ADDRESS = "/prototype/index.html";

/** The prototype itself, working, with its two rows of buttons that pretend to be the machine and the scale. */
export function Prototype() {
  return (
    <figure class={styles.screen}>
      <iframe class={styles.prototype} src={ADDRESS} title="The working prototype of Ritual" loading="lazy" />
      <div class={styles.controls}>
        <a href={ADDRESS} target="_blank" rel="noopener">
          Open it on its own
        </a>
      </div>
    </figure>
  );
}
