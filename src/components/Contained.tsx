import { Errored, type ParentProps } from "solid-js";
import { Caught } from "./Caught.tsx";

/**
 * Shows "Unavailable" in place of something that fails, such as one number, and leaves the rest alone. Without this, an
 * error stops the whole page, with the last readings on it as if they were live.
 */
export function Contained(props: ParentProps<{ readonly what: string }>) {
  return (
    // It tries again by itself when what it was given changes, so there's no button for that.
    <Errored
      fallback={(error) => (
        <Caught what={`${props.what} can't be shown:`} error={error()}>
          <span role="alert" class="unavailable">
            Unavailable
          </span>
        </Caught>
      )}
    >
      {props.children}
    </Errored>
  );
}
