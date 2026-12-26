import { Errored, type ParentProps } from "solid-js";
import { Caught } from "./Caught.tsx";

/**
 * A part of a screen with a title, which can fail by itself. Without something to catch it, an error in one part stops the
 * whole page, with the last readings on it as if they were live.
 */
export function Section(props: ParentProps<{ readonly title: string }>) {
  return (
    <section aria-label={props.title}>
      <h2>{props.title}</h2>
      {/* It tries again by itself when what it was given changes, so there's no button for that. */}
      <Errored
        fallback={(error) => (
          <Caught what={`${props.title} can't be shown:`} error={error()}>
            <p role="alert">Ritual can't show this right now.</p>
          </Caught>
        )}
      >
        {props.children}
      </Errored>
    </section>
  );
}
