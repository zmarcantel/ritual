import { whyNot, type CommandResult } from "./command.ts";

/** What became of adding something, with the id that Decaid gave it. */
export type Added<Id> = { readonly type: "added"; readonly id: Id } | Exclude<CommandResult, { type: "done" }>;

export function toAdded<Id extends string>(answer: { readonly type: string; readonly body?: unknown }): Added<Id> {
  const problem = whyNot(answer as Parameters<typeof whyNot>[0]);
  if (problem && problem.type !== "done") return problem;
  const { body } = answer;
  const id = typeof body === "object" && body !== null && "id" in body ? body.id : undefined;
  return typeof id === "string" ? { type: "added", id: id as Id } : { type: "unconfirmed" };
}
