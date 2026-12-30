import { createSignal, For, Match, onSettled, Show, Switch as Either, untrack } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Icon } from "../components/Icon.tsx";
import { Pill } from "../components/Pill.tsx";
import type { Range } from "../components/range.ts";
import { Segments } from "../components/Segments.tsx";
import { Stepper } from "../components/Stepper.tsx";
import { Switch } from "../components/Switch.tsx";
import { TextField } from "../components/TextField.tsx";
import { createDraft } from "../drink/draft.ts";
import { useStation } from "../station/context.ts";
import {
  pluginPage,
  type Plugin,
  type PluginChange,
  type PluginId,
  type PluginSetting,
  type PluginValues,
} from "../station/plugins.ts";
import styles from "./PluginSettings.module.css";
import { Option } from "./Settings.tsx";

/** Decaid's plugins. One that's on unfolds, if there's something to set. */
export function PluginSettings() {
  const { plugins } = useStation();
  onSettled(() => void plugins.ask());
  const [open, setOpen] = createSignal<PluginId>();
  return (
    <For
      each={plugins.all ?? []}
      keyed={({ id }) => id}
      fallback={<p class={styles.none}>{plugins.all ? "Decaid has no plugins." : "Waiting for Decaid"}</p>}
    >
      {(plugin) => (
        <PluginRow
          plugin={plugin()}
          isOpen={open() === plugin().id}
          onOpen={(isOpen) => setOpen(isOpen ? plugin().id : undefined)}
        />
      )}
    </For>
  );
}

interface RowProps {
  readonly plugin: Plugin;
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
}

function PluginRow(props: RowProps) {
  const { plugins } = useStation();
  const turning = createCommand(() => untrack(() => plugins.turn(props.plugin.id, !props.plugin.isOn)));
  const canOpen = () =>
    props.plugin.isOn && (props.plugin.settings.length > 0 || pageOf(props.plugin.id) !== undefined);
  const isOpen = () => props.isOpen && canOpen();
  const words = () => (
    <span>
      <b>{props.plugin.name}</b>
      <small>{turning.problem() ?? firstSentence(props.plugin.about ?? "")}</small>
    </span>
  );
  return (
    <div>
      <div class={styles.head}>
        <Show when={canOpen()} fallback={<div class={styles.words}>{words()}</div>}>
          <button
            type="button"
            class={styles.words}
            aria-expanded={isOpen() ? "true" : "false"}
            onClick={() => props.onOpen(!isOpen())}
          >
            {words()}
            <span class={styles.arrow}>
              <Icon name="more" size={20} />
            </span>
          </button>
        </Show>
        <Switch label={props.plugin.name} hidesLabel isOn={props.plugin.isOn} onChange={() => turning.run()} />
      </div>
      <Show when={isOpen()}>
        <div class={styles.inside}>
          <Inside plugin={props.plugin} />
        </div>
      </Show>
    </div>
  );
}

/** What was saved is asked for each time that it unfolds, because the plugin and other skins can change it too. */
function Inside(props: { readonly plugin: Plugin }) {
  const { plugins } = useStation();
  const id = untrack(() => props.plugin.id);
  const [saved, setSaved] = createSignal<PluginValues>();
  const [hasFailed, setHasFailed] = createSignal(false);
  onSettled(() => {
    let isGone = false;
    void plugins.values(id).then((values) => {
      if (isGone) return;
      if (values) setSaved(values);
      else setHasFailed(true);
    });
    return () => void (isGone = true);
  });
  return (
    <>
      <Show
        when={saved()}
        fallback={<p class={styles.none}>{hasFailed() ? "Decaid didn't say what's set." : "Waiting for Decaid"}</p>}
      >
        {(values) => <Fields plugin={props.plugin} saved={values()} onSaved={setSaved} />}
      </Show>
      <Show when={pageOf(id)}>
        {(page) => (
          <Option name={page().name} about={page().about}>
            <Pill onPress={() => window.location.assign(pluginPage(id))}>{page().button}</Pill>
          </Option>
        )}
      </Show>
    </>
  );
}

type Typed = Extract<PluginSetting, { readonly type: "text" | "secret" }>;
const isTyped = (setting: PluginSetting): setting is Typed => setting.type === "text" || setting.type === "secret";

interface FieldsProps {
  readonly plugin: Plugin;
  readonly saved: PluginValues;
  readonly onSaved: (values: PluginValues) => void;
}

/** A tap counts at once. What's typed needs a button, because half of a password is no password. */
function Fields(props: FieldsProps) {
  const { plugins } = useStation();
  const id = untrack(() => props.plugin.id);
  const change = async (changes: PluginChange) => {
    const result = await plugins.change(id, changes);
    const now = result.type === "done" ? await plugins.values(id) : undefined;
    if (now) props.onSaved(now);
    return result;
  };
  const draft = createDraft<Record<string, string | number | boolean>>((changes) => change(changes as PluginChange));
  const [typed, setTyped] = createSignal<Readonly<Record<string, string>>>({});
  const valueOf = ({ key }: PluginSetting) => draft.shown[key] ?? props.saved[key];
  const isNew = (setting: Typed) => {
    const text = typed()[setting.key];
    // An empty secret is one that nobody has typed.
    return text !== undefined && (setting.type === "secret" ? text !== "" : text !== textOf(setting));
  };
  const textOf = (setting: Typed) => {
    const now = valueOf(setting);
    return setting.type === "text" ? (typeof now === "string" ? now : setting.first) : "";
  };
  const texts = () => props.plugin.settings.filter(isTyped);
  const others = () => props.plugin.settings.filter((setting) => !isTyped(setting));
  const saving = createCommand(async () => {
    const news = untrack(() => texts().filter(isNew));
    const result = await change(Object.fromEntries(news.map(({ key }) => [key, untrack(typed)[key]?.trim() || null])));
    if (result.type === "done") setTyped({});
    return result;
  });
  return (
    <>
      <Show when={texts().length > 0}>
        <div class={styles.fields}>
          <For each={texts()} keyed={({ key }) => key}>
            {(setting) => (
              <div>
                <TextField
                  label={setting().label}
                  kind={setting().type === "secret" ? "secret" : "exact"}
                  value={typed()[setting().key] ?? textOf(setting())}
                  placeholder={
                    setting().type === "secret" && valueOf(setting()) === true ? "Saved. Type to replace it." : ""
                  }
                  onInput={(text) => setTyped((before) => ({ ...before, [setting().key]: text }))}
                />
                <Show when={(setting().about ?? "").length > LONG}>
                  <small class={styles.about}>{setting().about}</small>
                </Show>
              </div>
            )}
          </For>
        </div>
        <Show when={texts().some(isNew) || saving.problem()}>
          <div class={styles.save}>
            <Show when={saving.problem()}>{(problem) => <span role="alert">{problem()}</span>}</Show>
            <Pill isMain isDisabled={saving.isBusy()} onPress={saving.run}>
              Save
            </Pill>
          </div>
        </Show>
      </Show>
      <For each={others()} keyed={({ key }) => key}>
        {(setting) => (
          <Field
            setting={setting()}
            value={valueOf(setting())}
            onChange={(value) => draft.change({ [setting().key]: value })}
          />
        )}
      </For>
      <Show when={draft.problem}>
        {(problem) => (
          <p class={styles.problem} role="alert">
            {problem()}
          </p>
        )}
      </Show>
    </>
  );
}

interface FieldProps {
  readonly setting: PluginSetting;
  readonly value: string | number | boolean | undefined;
  readonly onChange: (value: string | number | boolean) => void;
}

function Field(props: FieldProps) {
  const as = <Type extends PluginSetting["type"]>(type: Type) =>
    props.setting.type === type ? (props.setting as Extract<PluginSetting, { readonly type: Type }>) : undefined;
  return (
    <Option name={props.setting.label} about={props.setting.about ?? ""}>
      <Either>
        <Match when={as("switch")}>
          {(setting) => (
            <Switch
              label={setting().label}
              hidesLabel
              isOn={typeof props.value === "boolean" ? props.value : setting().first}
              onChange={(isOn) => props.onChange(isOn)}
            />
          )}
        </Match>
        <Match when={as("number")}>
          {(setting) => {
            const now = () => (typeof props.value === "number" ? props.value : (setting().first ?? 0));
            return (
              <Stepper
                label={setting().label}
                value={now()}
                unit="none"
                range={rangeFor(now())}
                showsValue
                onChange={(value) => props.onChange(value)}
              />
            );
          }}
        </Match>
        <Match when={as("choice")}>
          {(setting) => (
            <Segments
              label={setting().label}
              choices={setting().choices.map((value) => ({ value, name: value }))}
              chosen={typeof props.value === "string" ? props.value : setting().first}
              onChoose={(value) => props.onChange(value)}
            />
          )}
        </Match>
      </Either>
    </Option>
  );
}

/** A plugin doesn't say what's allowed, nor what the number is of. */
const rangeFor = (now: number): Range => ({
  min: Math.min(0, Math.floor(now)),
  max: 100_000,
  step: Number.isInteger(now) ? 1 : 0.1,
});

/** Shorter than this, it only says the label in other words. */
const LONG = 40;

/** Some describe themselves in a whole paragraph. */
const firstSentence = (text: string): string => /^.*?[.!?](?=\s|$)/s.exec(text)?.[0] ?? text;

interface Page {
  readonly name: string;
  readonly about: string;
  readonly button: string;
}
/**
 * Some plugins have a page of their own. Only those are here that have a way back, because on a tablet there may be no other. It takes the
 * place of Ritual, because this one doesn't allow to be shown inside another page.
 */
const PAGES: Readonly<Record<string, Page>> = {
  "auto-flow-cal.reaplugin": {
    name: "Flow calibration",
    about: "The plugin's own page. Close brings you back here.",
    button: "Calibrate",
  },
};
const pageOf = (id: PluginId): Page | undefined => PAGES[id];
