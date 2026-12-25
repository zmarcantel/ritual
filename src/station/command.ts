import type { Route } from "../decaid/api.ts";
import type { Answer } from "../decaid/request.ts";

/** What became of a command. It's in the result, not thrown, so that a screen has to deal with it. */
export type CommandResult =
  | { readonly type: "done" }
  /** Decaid said no. The reason is in Decaid's own words. */
  | { readonly type: "refused"; readonly reason: string }
  /** No answer. Decaid may still have done it. */
  | { readonly type: "unreachable" }
  /** Decaid said yes, but we haven't seen it happen. */
  | { readonly type: "unconfirmed" };

/** Why Decaid isn't going to do it, or `undefined` if it said yes. That it did it still has to be seen. */
export function whyNot(answer: Answer<Route>): CommandResult | undefined {
  if (answer.type === "refused") return { type: "refused", reason: answer.reason };
  if (answer.type === "unreachable") return { type: "unreachable" };
  return undefined;
}
