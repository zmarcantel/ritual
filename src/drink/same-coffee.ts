// Adding a coffee that may be there already, or whose roaster may be, under another name.

import { isSameName } from "../kitchen/renames.ts";
import type { BagChange, Coffee, CoffeeId, CoffeeNames, NewCoffee } from "../station/coffees.ts";
import type { Added } from "../station/added.ts";
import type { CommandResult } from "../station/command.ts";
import type { Naming } from "./naming.ts";
import type { Shelf } from "./shelf.ts";
import { isSimilar } from "./similar.ts";

/** It's the one that's there, it's that one but this is its name, or it's another. */
export type SameAnswer = "keep" | "change" | "different";
export interface SameAnswers {
  readonly roaster?: SameAnswer;
  readonly coffee?: SameAnswer;
}
export interface SameQuestion {
  readonly about: keyof SameAnswers;
  readonly typed: string;
  readonly known: string;
  /** The roaster's, without those that were removed. */
  readonly coffees: readonly Coffee[];
  readonly answers: readonly SameAnswer[];
}
interface AddPlan {
  readonly type: "add";
  readonly names: CoffeeNames;
  /** What the roaster was called until now. */
  readonly renames: string | undefined;
  /** The one that gets the bag, if it isn't a new one. */
  readonly coffee: Coffee | undefined;
}
type Plan = { readonly type: "ask"; readonly question: SameQuestion } | AddPlan;

interface Known {
  readonly here: readonly Coffee[];
  readonly removed: readonly Coffee[];
  readonly naming: Naming;
}

/** The next question, or what to do once they're all answered. */
export function planFor(typed: CoffeeNames, answers: SameAnswers, { here, removed, naming }: Known): Plan {
  // Those that were removed too: their shots still count for the roaster.
  const all = [...here, ...removed];
  const found = naming.now({ id: undefined, ...typed }).roaster;
  const similar = all.some((each) => isSameName(each.roaster, found))
    ? undefined
    : all.find((each) => isSimilar(each.roaster, typed.roaster, "roaster"))?.roaster;
  const of = (roaster: string) => here.filter((each) => isSameName(each.roaster, roaster));
  if (similar !== undefined && answers.roaster === undefined) {
    const question = { about: "roaster", typed: typed.roaster, known: similar, coffees: of(similar) } as const;
    return { type: "ask", question: { ...question, answers: ["keep", "change", "different"] } };
  }
  const known = similar !== undefined && answers.roaster !== "different" ? similar : found;
  const roaster = similar !== undefined && answers.roaster === "change" ? typed.roaster : known;

  const its = of(known);
  const name = naming.now({ id: undefined, roaster: known, name: typed.name }).name;
  const like =
    its.find((each) => isSameName(each.name, name)) ?? its.find((each) => isSimilar(each.name, typed.name, "coffee"));
  if (like && answers.coffee === undefined) {
    // One roaster can't have two with the same name, and there's nothing to change it to.
    const isSame = isSameName(like.name, typed.name);
    const question = { about: "coffee", typed: typed.name, known: like.name, coffees: its } as const;
    return { type: "ask", question: { ...question, answers: isSame ? ["keep"] : ["keep", "change", "different"] } };
  }
  const coffee = answers.coffee === "different" ? undefined : like;
  return {
    type: "add",
    names: { roaster, name: coffee && answers.coffee === "keep" ? coffee.name : typed.name },
    renames: roaster === known ? undefined : known,
    coffee,
  };
}

/** What else is known about its beans. */
export type Beans = Omit<NewCoffee, keyof CoffeeNames>;
/** Whatever somebody wrote themselves stays. */
const missingIn = (coffee: Coffee, { variety, ...others }: Beans): Beans => ({
  ...Object.fromEntries(Object.entries(others).filter(([key]) => coffee[key as keyof typeof others] === undefined)),
  ...(variety && coffee.variety.length === 0 ? { variety } : {}),
});

interface AddWith {
  readonly bag: BagChange;
  readonly beans: Beans;
  readonly like: CoffeeId | undefined;
  readonly dose: number;
}

/** Can be done again if something of it failed. `dose` says whether the open bag is as good as empty. */
export async function addAs(
  shelf: Shelf,
  { names, renames, coffee }: AddPlan,
  { bag, beans, like, dose }: AddWith,
): Promise<Added<CoffeeId>> {
  const steps: (() => Promise<CommandResult>)[] = [];
  if (renames !== undefined) steps.push(() => shelf.renameRoaster(renames, names.roaster));
  if (coffee) {
    const change = { ...missingIn(coffee, beans), ...(coffee.name === names.name ? {} : { name: names.name }) };
    if (Object.keys(change).length > 0) steps.push(() => shelf.correct(coffee.id, change));
  }
  if (coffee) {
    const [old] = shelf.bagsOf(coffee);
    const isEmpty = shelf.countsBags && old?.left !== undefined && old.left < dose;
    steps.push(() => shelf.addBag(coffee, bag, isEmpty ? old : undefined));
  }
  for (const step of steps) {
    const result = await step();
    if (result.type !== "done") return result;
  }
  return coffee ? { type: "added", id: coffee.id } : shelf.add({ ...names, ...beans }, bag, like);
}

export type CascadeAnswer = "all" | "one";
export interface CascadeQuestion {
  readonly name: string;
  readonly from: string;
  readonly to: string;
  /** From the same roaster, which would change too. */
  readonly others: readonly Coffee[];
  readonly first: CascadeAnswer;
}

/** Whether another roaster for this coffee is meant for all of that roaster's. It only asks if that's not clear. */
export function cascadeFor(coffee: Coffee, now: CoffeeNames, here: readonly Coffee[]): CascadeAnswer | CascadeQuestion {
  const { id, roaster: from } = coffee;
  const to = now.roaster;
  if (to === from || from.trim() === "") return "one";
  // Only spelled otherwise, and nobody wants it in two ways.
  if (isSameName(from, to)) return "all";
  const rest = here.filter((each) => each.id !== id);
  const others = rest.filter((each) => isSameName(each.roaster, from));
  if (others.length === 0) return "all";
  const its = rest.filter((each) => isSameName(each.roaster, to));
  // One roaster can't have two coffees with the same name.
  const names = [now.name, ...its.map(({ name }) => name)];
  if (others.some((each) => names.some((name) => isSameName(name, each.name)))) return "one";
  // If the other roaster is there already, this coffee was probably just under the wrong one.
  return { name: now.name, from, to, others, first: its.length > 0 ? "one" : "all" };
}
