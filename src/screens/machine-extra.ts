import { createDraft } from "../drink/draft.ts";
import { useStation } from "../station/context.ts";
import type { Extras } from "../station/machine.ts";

/** One of the things that the machine itself keeps. It shows at once, and goes back if the machine doesn't take it. */
export function createExtra<Name extends keyof Extras>(name: Name) {
  const station = useStation();
  const draft = createDraft<Extras>(
    async (changes) => (await station.machine?.changeExtras(changes)) ?? { type: "unreachable" },
  );
  return {
    /** `undefined` until the machine has said. */
    chosen: (): Extras[Name] => draft.shown[name] ?? station.machine?.extras?.[name],
    choose: (value: NonNullable<Extras[Name]>) => draft.change({ [name]: value }),
    problem: () => draft.problem,
  };
}
