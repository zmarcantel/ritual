import type { ScreenName } from "./pictures";
import styles from "./design.module.css";

interface Props {
  /** As in `scripts/film/story.ts`. */
  name: "flat-white" | "scan";
  alt: string;
  /** For whoever asked for less movement. A film can't be paused. */
  still: ScreenName;
}

const file = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/** Ritual in a kitchen in 3D. `npm run film` makes them. */
export function Film(props: Props) {
  return (
    <figure class={styles.screen}>
      <div class={styles.picture}>
        <picture>
          <source media="(prefers-reduced-motion: reduce)" srcset={file(`pictures/${props.still}-dark.webp`)} />
          <img src={file(`film/${props.name}.webp`)} alt={props.alt} width={800} height={853} loading="lazy" />
        </picture>
      </div>
    </figure>
  );
}
