import { createEffect, type ParentProps } from "solid-js";

/** What to show instead of something that failed. It logs the error, so that it can be found later. */
export function Caught(props: ParentProps<{ readonly what: string; readonly error: unknown }>) {
  createEffect(
    () => [props.what, props.error] as const,
    ([what, error]) => console.error(what, error),
  );
  return <>{props.children}</>;
}
