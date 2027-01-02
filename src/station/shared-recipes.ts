// The recipes that skins share. DYE2 keeps them in its part of Decaid's store, and they're there whether it's on or off. The guide's
// page on recipes says what's in one.

import type { Profile as DecaidProfile, ProfileStep as DecaidStep } from "../../.decaid/rest.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { grindOf } from "./grind-of.ts";
import { toSend } from "./machine.ts";
import type { SteamSettings } from "./machine-messages.ts";
import { numberOf } from "./number-of.ts";
import { textOf } from "./text-of.ts";

declare const isSharedRecipe: unique symbol;
export type SharedRecipeId = string & { readonly [isSharedRecipe]: true };

/** What the machine and the grinder need for it. Each is `undefined` if the recipe doesn't say. */
export interface RecipeValues {
  readonly coffee: { readonly name: string; readonly roaster: string; readonly bagId: string | undefined } | undefined;
  readonly grinder: { readonly id: string; readonly name: string } | undefined;
  /** At the temperature that it's brewed at. */
  readonly profile: DecaidProfile | undefined;
  readonly dose: number | undefined;
  readonly targetYield: number | undefined;
  readonly grind: string | undefined;
  /** The other apps save this for an espresso too, so it doesn't mean that there's milk in it. */
  readonly steam: SteamSettings | undefined;
  readonly water: { readonly temperature: number; readonly flow: number; readonly volume: number } | undefined;
}

export type Addition = "milk" | "water";

/** What only Ritual knows about a recipe. It lies beside the rest, and the other apps leave it alone. */
export interface RitualPart {
  /** Which drink it is, as the kitchen has it. */
  readonly drink: string;
  /** Of the steam and the water, only what goes in the drink counts as a change. */
  readonly adds: Addition | undefined;
  readonly milk: { readonly id: string; readonly grams: number } | undefined;
  readonly style: string | undefined;
}

export interface SharedRecipe {
  readonly id: SharedRecipeId;
  readonly name: string;
  /** In milliseconds. */
  readonly savedAt: number | undefined;
  readonly values: RecipeValues;
  /** `undefined` for one that Ritual didn't make, or that's a copy of one of its own. */
  readonly ritual: RitualPart | undefined;
  /** Whether another app changed what makes the drink since Ritual saved it. */
  readonly isChangedElsewhere: boolean;
}

/** One of Ritual's, to save. */
export interface RecipeToShare extends Pick<SharedRecipe, "id" | "name" | "values"> {
  readonly ritual: RitualPart;
}

export interface SharedRecipes {
  /** `undefined` if Decaid didn't say. */
  ask(): Promise<readonly SharedRecipe[] | undefined>;
  /** Adds it, or changes the one with its id. What Ritual doesn't know about stays as it is. */
  save(recipe: RecipeToShare): Promise<CommandResult>;
  remove(id: SharedRecipeId): Promise<CommandResult>;
}

type Raw = Readonly<Record<string, unknown>>;
const NAMESPACE = "dye2.reaplugin";
const KEY = "recipes";
/** Of Ritual's part, for a later Ritual that keeps it in another way. One that we don't know doesn't count. */
const VERSION = 1;

export function createSharedRecipes(transport: Transport): SharedRecipes {
  /** One change after the other, because each reads the list and writes all of it. */
  let last: Promise<unknown> = Promise.resolve();

  /** Reads it again just before it writes, as DYE2 does. Two apps in the same moment can still lose a change. */
  function change(update: (rows: readonly unknown[]) => readonly unknown[]): Promise<CommandResult> {
    const changing = last.then(async (): Promise<CommandResult> => {
      const rows = await askRows(transport);
      // Never as if there were none, or the write would remove them all.
      if (rows.type !== "done") return rows;
      const answer = await transport.request("POST /api/v1/store/{namespace}/{key}", {
        params: { namespace: NAMESPACE, key: KEY },
        // Decaid takes any JSON, but its specification says that it's an object.
        body: update(rows.rows) as unknown as object,
      });
      return whyNot(answer) ?? { type: "done" };
    });
    // One that failed doesn't hold up the next.
    last = changing.catch(() => undefined);
    return changing;
  }

  return {
    async ask() {
      const rows = await askRows(transport);
      return rows.type === "done" ? rows.rows.flatMap((row) => toShared(row) ?? []) : undefined;
    },
    save: (recipe) =>
      change((rows) => {
        const isIt = (row: unknown) => isRaw(row) && row.id === recipe.id;
        const old = rows.find(isIt);
        const savedAt = new Date().toISOString();
        if (isRaw(old)) return rows.map((row) => (row === old ? toRow(recipe, old, savedAt) : row));
        // Ritual doesn't take one of the five places on another skin's screen, and without one it's `null`. Before there were
        // places, the list's own order counted, and one `null` would end that for all of them.
        const hasPlaces = rows.length === 0 || rows.some((row) => isRaw(row) && row.stripSlot !== undefined);
        return [...rows, toRow(recipe, hasPlaces ? { stripSlot: null } : {}, savedAt)];
      }),
    remove: (id) => change((rows) => rows.filter((row) => !isRaw(row) || row.id !== id)),
  };
}

type Rows = { readonly type: "done"; readonly rows: readonly unknown[] } | Exclude<CommandResult, { type: "done" }>;

async function askRows(transport: Transport): Promise<Rows> {
  // All of it, because asking only for the recipes says "not found" if there are none, and then it could be anything.
  const answer = await transport.request("GET /api/v1/store/{namespace}", {
    params: { namespace: NAMESPACE },
    query: { full: "1" },
  });
  if (answer.type === "unreadable") return { type: "refused", reason: "Its answer about recipes can't be read." };
  if (answer.type !== "ok") return answer;
  const all: unknown = answer.body;
  const rows = isRaw(all) ? (all[KEY] ?? []) : undefined;
  return Array.isArray(rows)
    ? { type: "done", rows }
    : { type: "refused", reason: "The recipes that skins share aren't a list." };
}

function toShared(row: unknown): SharedRecipe | undefined {
  if (!isRaw(row) || typeof row.id !== "string") return undefined;
  const values = toValues(row);
  const part = toPart(row);
  const savedAt = Date.parse(textOf(row.capturedAt) ?? "");
  return {
    id: row.id as SharedRecipeId,
    name: textOf(row.name) ?? textOf(row.title) ?? "Recipe",
    savedAt: Number.isNaN(savedAt) ? undefined : savedAt,
    values,
    ritual: part?.ritual,
    isChangedElsewhere: part !== undefined && part.hash !== hashOf(values, part.ritual.adds),
  };
}

/** `workflow` is what another app sends to the machine, so it's what counts. Without it, there are the numbers it was made from. */
function toValues(row: Raw): RecipeValues {
  const workflow = partOf(row, "workflow");
  const context = partOf(workflow, "context");
  const numbers = partOf(row, "dashboardVariables");
  const amount = (value: unknown, other: unknown) => numberOf(value) || numberOf(other) || undefined;
  const coffee = textOf(context.coffeeName) ?? textOf(row.beanName);
  const grinder = textOf(context.grinderId);
  const steam = partOf(workflow, "steamSettings");
  const water = partOf(workflow, "hotWaterData");
  return {
    coffee:
      coffee === undefined
        ? undefined
        : {
            name: coffee,
            roaster: textOf(context.coffeeRoaster) ?? textOf(row.beanRoaster) ?? "",
            bagId: textOf(context.beanBatchId) ?? textOf(row.beanBatchId),
          },
    grinder: grinder === undefined ? undefined : { id: grinder, name: textOf(context.grinderModel) ?? "" },
    profile: [workflow.profile, row.profileSnapshot].find(isWhole),
    dose: amount(context.targetDoseWeight, numbers.dose),
    targetYield: amount(context.targetYield, numbers.drink),
    grind: grindOf(context.grinderSetting) ?? grindOf(numberOf(numbers.grind)?.toString()),
    steam: allOf({
      temperature: numberOf(steam.targetTemperature) ?? numberOf(numbers.steamTempC),
      flow: numberOf(steam.flow) ?? numberOf(numbers.steamFlowMls),
      // Without a time, the steam is off.
      seconds: amount(steam.duration, numbers.steamTimeS),
    }),
    water: allOf({
      temperature: numberOf(water.targetTemperature) ?? numberOf(numbers.hotWaterTempC),
      flow: numberOf(water.flow) ?? numberOf(numbers.hotWaterFlowMls),
      volume: amount(water.volume, numbers.hotWaterMl),
    }),
  };
}

function toPart({ id, ritual }: Raw): { readonly ritual: RitualPart; readonly hash: string } | undefined {
  // With another id, it's a copy that somebody made of it, and so a recipe of its own.
  if (!isRaw(ritual) || ritual.version !== VERSION || ritual.id !== id) return undefined;
  const { drink, adds, style, hash } = ritual;
  if (typeof drink !== "string" || typeof hash !== "string") return undefined;
  const { id: milk, grams } = partOf(ritual, "milk");
  return {
    ritual: {
      drink,
      adds: adds === "milk" || adds === "water" ? adds : undefined,
      milk: typeof milk === "string" && typeof grams === "number" ? { id: milk, grams } : undefined,
      style: textOf(style),
    },
    hash,
  };
}

/**
 * On top of `old`, so that what only the other apps know stays. They have most values twice: once for their own screens, and once as
 * what's sent to the machine. Both have to agree, because one app reads the one, and another the other.
 */
function toRow({ id, name, values, ritual }: RecipeToShare, old: Raw, savedAt: string): Raw {
  const { coffee, grinder, dose, targetYield, grind } = values;
  const steam = ritual.adds === "milk" ? values.steam : undefined;
  const water = ritual.adds === "water" ? values.water : undefined;
  const profile = values.profile && toSend(values.profile);
  const workflow = partOf(old, "workflow");
  const context = partOf(workflow, "context");
  const extras = partOf(context, "extras");
  const isSameProfile = profile !== undefined && profile.title === old.profileTitle;
  // Otherwise a zero from "0" would be lost, and text that's no number would be `NaN`.
  const grindNumber = grind === undefined || grind === "" || Number.isNaN(Number(grind)) ? null : Number(grind);
  const inCup = {
    beanBatchId: coffee?.bagId ?? null,
    coffeeName: coffee?.name ?? null,
    coffeeRoaster: coffee?.roaster ?? null,
    grinderId: grinder?.id ?? null,
    grinderModel: grinder?.name ?? null,
  };
  return {
    ...old,
    id,
    name,
    title: name,
    beanName: inCup.coffeeName,
    beanRoaster: inCup.coffeeRoaster,
    beanBatchId: inCup.beanBatchId,
    subtitle: inCup.coffeeName ?? "",
    // Another profile's id would bring that one back.
    profileId: isSameProfile ? (old.profileId ?? null) : null,
    profileTitle: profile?.title ?? null,
    profileSnapshot: profile ?? null,
    dashboardVariables: {
      ...partOf(old, "dashboardVariables"),
      dose: dose ?? null,
      drink: targetYield ?? null,
      grind: grindNumber,
      grinderId: inCup.grinderId,
      grinderModel: inCup.grinderModel,
      brewC: numberOf(profile?.steps[0]?.temperature) ?? null,
      ...(steam && { steamTempC: steam.temperature, steamTimeS: steam.seconds, steamFlowMls: steam.flow }),
      ...(water && { hotWaterTempC: water.temperature, hotWaterMl: water.volume, hotWaterFlowMls: water.flow }),
    },
    workflow: {
      ...workflow,
      context: {
        ...context,
        ...inCup,
        targetDoseWeight: dose ?? null,
        // Decaid refuses `null` here. 0 is for none.
        targetYield: targetYield ?? 0,
        grinderSetting: grind ?? null,
        extras: { ...extras, dye: { ...partOf(extras, "dye"), v: 1, ...marksFor(inCup) } },
      },
      ...(profile ? { profile } : {}),
      ...(steam && {
        steamSettings: {
          ...partOf(workflow, "steamSettings"),
          targetTemperature: steam.temperature,
          duration: steam.seconds,
          flow: steam.flow,
        },
      }),
      ...(water && {
        hotWaterData: {
          ...partOf(workflow, "hotWaterData"),
          targetTemperature: water.temperature,
          volume: water.volume,
          flow: water.flow,
        },
      }),
    },
    capturedAt: savedAt,
    ritual: { ...partOf(old, "ritual"), version: VERSION, id, ...toKeep(ritual), hash: hashOf(values, ritual.adds) },
  };
}

/** `null` instead of leaving it out, or what was there before would stay. */
const toKeep = ({ drink, adds, milk, style }: RitualPart) => ({
  drink,
  adds: adds ?? null,
  milk: milk ?? null,
  style: style ?? null,
});

/** The others only clear those after a shot that are marked as coming from a recipe. */
const marksFor = (inCup: Readonly<Record<string, string | null>>) =>
  Object.fromEntries(Object.entries(inCup).map(([field, value]) => [field, value === null ? null : true]));

/**
 * Changes when the drink would be another one, and with nothing else, such as the name, or where the recipe is on somebody's screen.
 * Apps write numbers differently, so they're rounded first, to less than a machine or a grinder notices.
 */
function hashOf(values: RecipeValues, adds: Addition | undefined): string {
  const { coffee, grinder, profile, dose, targetYield, grind, steam, water } = values;
  const what = {
    // Not the bag, because there's a new one every few weeks.
    coffee: coffee && [coffee.name, coffee.roaster],
    grinder: grinder?.id,
    steps: profile?.steps.map(plainStep),
    dose,
    targetYield,
    // Not every grinder is set by a number.
    grind: grind === undefined || Number.isNaN(Number(grind)) ? grind : Number(grind),
    steam: adds === "milk" ? steam : undefined,
    water: adds === "water" ? water : undefined,
  };
  return fnv1a(JSON.stringify(plain(what)));
}

/** Whether saving it would change nothing. */
export function isSameRecipe(old: SharedRecipe, { name, values, ritual }: RecipeToShare): boolean {
  return (
    !old.isChangedElsewhere &&
    old.name === name &&
    old.values.coffee?.bagId === values.coffee?.bagId &&
    isSameValue(old.ritual, ritual) &&
    hashOf(old.values, ritual.adds) === hashOf(values, ritual.adds)
  );
}
/** Whether two are the same once they're rounded, also if one is text. */
export const isSameValue = (a: unknown, b: unknown): boolean =>
  JSON.stringify(plain(asNumber(a))) === JSON.stringify(plain(asNumber(b)));
const asNumber = (value: unknown) =>
  typeof value === "string" && value !== "" && !Number.isNaN(Number(value)) ? Number(value) : value;

/** The machine only goes by these. */
function plainStep(step: DecaidStep) {
  const { name: _, ...rest } = step;
  return rest;
}

/** The same for the same content: rounded, sorted, and without what's `null` or missing. */
function plain(value: unknown): unknown {
  if (typeof value === "number") return Math.round(value * 100) / 100;
  if (Array.isArray(value)) return value.map(plain);
  if (!isRaw(value)) return value;
  const kept = Object.entries(value).filter(([, each]) => each !== undefined && each !== null);
  return kept.sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, each]) => [name, plain(each)]);
}

/** The browser's own hashes only work on a page from a safe address, and Decaid's isn't one. This only has to notice a change. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

const isRaw = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const partOf = (value: Raw, name: string): Raw => {
  const part = value[name];
  return isRaw(part) ? part : {};
};
const isWhole = (value: unknown): value is DecaidProfile =>
  isRaw(value) && typeof value.title === "string" && Array.isArray(value.steps) && value.steps.length > 0;

/** `undefined` if one of them is. */
function allOf<Name extends string>(
  values: Readonly<Record<Name, number | undefined>>,
): Record<Name, number> | undefined {
  return Object.values(values).every((value) => value !== undefined) ? (values as Record<Name, number>) : undefined;
}
