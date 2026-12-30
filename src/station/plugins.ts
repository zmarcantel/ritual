// Decaid's plugins: which there are, whether they're on, and what somebody can set in them. Each plugin says itself what that is.

import { createSignal } from "solid-js";
import type { PluginManifest, PluginSettingSchema, PluginSettingSchemaType } from "../../.decaid/rest.ts";
import { decaidAddress } from "../decaid/address.ts";
import type { Transport } from "../decaid/transport.ts";
import { whyNot, type CommandResult } from "./command.ts";
import { isOneOf } from "./one-of.ts";
import { createQuestion } from "./question.ts";
import { textOf } from "./text-of.ts";

declare const isPluginId: unique symbol;
export type PluginId = string & { readonly [isPluginId]: true };

interface SettingBase {
  /** The plugin's own name for it, which it's saved by. */
  readonly key: string;
  readonly label: string;
  readonly about: string | undefined;
}
/** Something that can be set in a plugin, and what it is when nobody has. */
export type PluginSetting =
  | (SettingBase & { readonly type: "switch"; readonly first: boolean })
  | (SettingBase & { readonly type: "number"; readonly first: number | undefined })
  | (SettingBase & { readonly type: "text"; readonly first: string })
  /** Such as a password. Decaid keeps it, and only says whether there is one. */
  | (SettingBase & { readonly type: "secret" })
  | (SettingBase & {
      readonly type: "choice";
      readonly choices: readonly string[];
      readonly first: string | undefined;
    });

export interface Plugin {
  readonly id: PluginId;
  readonly name: string;
  readonly about: string | undefined;
  readonly isOn: boolean;
  readonly settings: readonly PluginSetting[];
}

/** What was saved, by `key`. A secret is only whether it's set. */
export type PluginValues = Readonly<Record<string, string | number | boolean>>;
/** `null` is back to what it was at first. */
export type PluginChange = Readonly<Record<string, string | number | boolean | null>>;

export interface Plugins {
  /** By name. `undefined` until somebody has asked and Decaid has answered. */
  readonly all: readonly Plugin[] | undefined;
  ask(): Promise<void>;
  turn(id: PluginId, isOn: boolean): Promise<CommandResult>;
  /** `undefined` without an answer. */
  values(id: PluginId): Promise<PluginValues | undefined>;
  /** What isn't in it stays as it is. The plugin starts again with it. */
  change(id: PluginId, change: PluginChange): Promise<CommandResult>;
}

export function createPlugins(transport: Transport): Plugins & { forget(): void } {
  const [all, setAll] = createSignal<readonly Plugin[]>();
  // Solid applies a change a moment later, and `turn` has to know at once.
  let latest: readonly Plugin[] = [];
  const question = createQuestion(
    () => askPlugins(transport),
    (plugins) => {
      latest = plugins;
      setAll(plugins);
    },
  );
  return {
    get all() {
      return all();
    },
    ask: () => question.ask(),
    forget: () => question.giveUp(),
    async turn(id, isOn) {
      const answer = await transport.request(
        isOn ? "POST /api/v1/plugins/{id}/enable" : "POST /api/v1/plugins/{id}/disable",
        { params: { id } },
      );
      const problem = whyNot(answer);
      await question.ask();
      if (problem) return problem;
      // One with a mistake in it is allowed to start, and doesn't.
      return { type: latest.find((plugin) => plugin.id === id)?.isOn === isOn ? "done" : "unconfirmed" };
    },
    async values(id) {
      const answer = await transport.request("GET /api/v1/plugins/{id}/settings", { params: { id } });
      return answer.type === "ok" ? toValues(answer.body) : undefined;
    },
    async change(id, change) {
      const answer = await transport.request("POST /api/v1/plugins/{id}/settings", { params: { id }, body: change });
      return whyNot(answer) ?? { type: "done" };
    },
  };
}

async function askPlugins(transport: Transport): Promise<readonly Plugin[] | undefined> {
  const answer = await transport.request("GET /api/v1/plugins");
  if (answer.type !== "ok" || !Array.isArray(answer.body)) return undefined;
  return answer.body
    .flatMap((raw) => toPlugin(raw) ?? [])
    .sort((one, other) => one.name.localeCompare(other.name, "en", { sensitivity: "base", numeric: true }));
}

function toPlugin({ id, name, description, loaded, settings }: PluginManifest): Plugin | undefined {
  if (typeof id !== "string") return undefined;
  return {
    id: id as PluginId,
    name: textOf(name) ?? id,
    about: textOf(description),
    isOn: loaded === true,
    settings: Object.entries(settings ?? {}).flatMap(([key, schema]) => toSetting(key, schema) ?? []),
  };
}

const TYPES: Readonly<Record<PluginSettingSchemaType, true>> = {
  string: true,
  number: true,
  boolean: true,
  enum: true,
};

/** `undefined` for a kind that we don't know, from a newer Decaid. */
function toSetting(key: string, schema: PluginSettingSchema): PluginSetting | undefined {
  if (!isOneOf(TYPES, schema.type)) return undefined;
  const label = textOf(schema.label)?.trim() || key;
  const about = textOf(schema.description);
  // Many only say the same again.
  const base = { key, label, about: about === label ? undefined : about };
  const { default: first, values, secure } = schema;
  if (secure === true) return { ...base, type: "secret" };
  switch (schema.type) {
    case "boolean":
      return { ...base, type: "switch", first: first === true };
    case "number":
      return { ...base, type: "number", first: typeof first === "number" ? first : undefined };
    case "string":
      return { ...base, type: "text", first: typeof first === "string" ? first : "" };
    case "enum":
      return { ...base, type: "choice", choices: values ?? [], first: typeof first === "string" ? first : undefined };
  }
}

function toValues(body: unknown): PluginValues {
  if (typeof body !== "object" || body === null) return {};
  const known = Object.entries(body).flatMap(([key, value]: [string, unknown]) => {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return [[key, value]];
    // A secret.
    const isSet = typeof value === "object" && value !== null ? (value as { isSet?: unknown }).isSet : undefined;
    return typeof isSet === "boolean" ? [[key, isSet]] : [];
  });
  return Object.fromEntries(known) as PluginValues;
}

/** The address of a plugin's own page, which comes back to Ritual when it's closed. */
export function pluginPage(id: PluginId): string {
  const { http } = decaidAddress(window.location, import.meta.env.DEV);
  return `${http}/api/v1/plugins/${encodeURIComponent(id)}/ui?${new URLSearchParams({ returnTo: `${window.location.origin}/` })}`;
}
