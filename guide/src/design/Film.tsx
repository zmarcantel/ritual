import styles from "./design.module.css";

const file = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/** Ritual making a flat white, in a kitchen in 3D. `npm run film` makes it. */
export function Film() {
  return (
    <figure class={styles.screen}>
      <div class={styles.picture} style={{ "max-width": "600px" }}>
        <picture>
          {/* It can't be paused, so whoever asked for less movement gets a picture. */}
          <source media="(prefers-reduced-motion: reduce)" srcset={file("pictures/brew-pouring-dark.webp")} />
          <img
            src={file("film/flat-white.webp")}
            alt="Somebody picks a Flat White and a coffee on the tablet, weighs the beans, brews, weighs and steams the milk, and pours it. Ritual goes on to the next step by itself, and stops the shot at its weight"
          />
        </picture>
      </div>
    </figure>
  );
}
