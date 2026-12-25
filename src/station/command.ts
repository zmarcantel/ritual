/** What became of a command. It's in the result, not thrown, so that a screen has to deal with it. */
export type CommandResult =
  | { readonly type: "done" }
  /** Decaid said no. The reason is in Decaid's own words. */
  | { readonly type: "refused"; readonly reason: string }
  /** No answer. Decaid may still have done it. */
  | { readonly type: "unreachable" }
  /** Decaid said yes, but we haven't seen it happen. */
  | { readonly type: "unconfirmed" };
