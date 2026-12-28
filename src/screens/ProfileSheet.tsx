import { createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { createCommand } from "../components/command.ts";
import { Icon } from "../components/Icon.tsx";
import { MainButton } from "../components/NextThing.tsx";
import { Part } from "../components/Part.tsx";
import { curveOf } from "../components/profile-curve.ts";
import { settledNumber } from "../components/quantity.ts";
import { Sheet } from "../components/Sheet.tsx";
import { useCleaning } from "../drink/cleaning.ts";
import { useDrink } from "../drink/drink.ts";
import { useStation } from "../station/context.ts";
import type { ProfileId, SavedProfile } from "../station/profiles.ts";
import styles from "./ProfileSheet.module.css";
import { recentProfiles, rememberProfile } from "./recent-profiles.ts";

interface Folder {
  readonly name: string;
  readonly profiles: readonly SavedProfile[];
}

interface Props {
  readonly onClose: () => void;
  /** For something else than the next shot. Then the machine isn't told. */
  readonly pick?: { readonly chosen: string | undefined; readonly onPick: (profile: SavedProfile) => void };
}

/** Choosing what to brew with. Looking at one changes nothing until it's used. */
export function ProfileSheet(props: Props) {
  const cleaning = useCleaning();
  const station = useStation();
  const drink = useDrink();
  const recent = recentProfiles();
  const [search, setSearch] = createSignal("");
  const [chosenId, setChosenId] = createSignal<ProfileId>();
  onSettled(() => void station.profiles.ask());

  const all = () => station.profiles.all ?? [];
  const isInUse = (profile: SavedProfile) =>
    profile.title === (props.pick ? props.pick.chosen : cleaning.coffeeProfile);
  const chosen = createMemo(() => all().find(({ id }) => id === chosenId()) ?? all().find(isInUse) ?? all()[0]);
  /** The one in use is there too, whoever chose it. */
  const lately = createMemo(() => {
    const used = recent.flatMap((id) => all().find((profile) => profile.id === id) ?? []);
    const current = all().find(isInUse);
    return !current || used.includes(current) ? used : [current, ...used];
  });
  const folders = createMemo((): readonly Folder[] => {
    const names = [...new Set(all().flatMap(({ folder }) => folder ?? []))];
    return names.map((name) => ({ name, profiles: all().filter(({ folder }) => folder === name) }));
  });
  const found = createMemo(() => {
    const words = search().trim().toLowerCase();
    if (words === "") return undefined;
    return all().filter(({ title, author }) => `${title} ${author ?? ""}`.toLowerCase().includes(words));
  });

  const row = (profile: SavedProfile, name = profile.title) => (
    <button
      type="button"
      class={styles.row}
      aria-pressed={profile.id === chosen()?.id ? "true" : "false"}
      onClick={() => setChosenId(profile.id)}
    >
      <span class={styles.about}>
        <b>{name}</b>
        <Show when={profile.notes}>{(notes) => <small>{notes()}</small>}</Show>
      </span>
      <Show when={isInUse(profile)}>
        <span class={styles.used}>In use</span>
      </Show>
    </button>
  );

  return (
    <Sheet
      title="Profile"
      isWide
      onClose={props.onClose}
      tools={
        <label class={styles.search}>
          <Icon name="search" size={20} />
          <input
            type="text"
            placeholder="Search"
            aria-label="Search profiles"
            onInput={(event) => setSearch(event.currentTarget.value)}
          />
        </label>
      }
    >
      <Show when={station.profiles.all} fallback={<p class={styles.none}>Looking for profiles…</p>}>
        <div class={styles.columns}>
          <div class={styles.list}>
            <Show
              when={found()}
              fallback={
                <>
                  <Show when={lately().length > 0}>
                    <Part title="Used lately">
                      <div>
                        <For each={lately()}>{(profile) => row(profile)}</For>
                      </div>
                    </Part>
                  </Show>
                  <Part title={`All ${all().length}`} label="All">
                    <div>
                      <For each={folders()}>
                        {(folder) => <FolderRow folder={folder}>{(profile) => row(profile, profile.name)}</FolderRow>}
                      </For>
                      <For each={all().filter(({ folder }) => folder === undefined)}>{(profile) => row(profile)}</For>
                    </div>
                  </Part>
                </>
              }
            >
              {(matches) => (
                <section aria-label="Found">
                  <For each={matches()} fallback={<p class={styles.none}>Nothing found.</p>}>
                    {(profile) => row(profile)}
                  </For>
                </section>
              )}
            </Show>
          </div>
          <Show when={chosen()}>
            {(profile) => (
              <Preview
                profile={profile()}
                onPick={props.pick?.onPick}
                onUsed={() => {
                  rememberProfile(profile().id);
                  // It came with these, so they aren't something that somebody changed.
                  drink.recipe.settle(["temperature", "targetYield"]);
                  props.onClose();
                }}
              />
            )}
          </Show>
        </div>
      </Show>
    </Sheet>
  );
}

/** Closed at first, and opens in place. */
function FolderRow(props: {
  readonly folder: Folder;
  readonly children: (profile: SavedProfile) => ReturnType<typeof FolderRow>;
}) {
  const [isOpen, setIsOpen] = createSignal(false);
  return (
    <>
      <button
        type="button"
        class={styles.folder}
        aria-expanded={isOpen() ? "true" : "false"}
        onClick={() => setIsOpen((is) => !is)}
      >
        <Icon name="folder" size={24} />
        <b>{props.folder.name}</b>
        <small>{props.folder.profiles.length}</small>
        <Icon name={isOpen() ? "more" : "next"} size={18} />
      </button>
      <Show when={isOpen()}>
        <div class={styles.inside}>
          <For each={props.folder.profiles}>{(profile) => props.children(profile)}</For>
        </div>
      </Show>
    </>
  );
}

const CURVE = { width: 330, height: 100 } as const;

function Preview(props: {
  readonly profile: SavedProfile;
  readonly onPick?: ((profile: SavedProfile) => void) | undefined;
  readonly onUsed: () => void;
}) {
  const station = useStation();
  const curve = createMemo(() => curveOf(props.profile.steps, CURVE.width, CURVE.height));
  const command = createCommand(async () => {
    const result = await station.profiles.use(props.profile.id);
    if (result.type === "done") props.onUsed();
    return result;
  });
  return (
    <div class={styles.choice}>
      <article class={styles.preview} aria-label={props.profile.title}>
        <h3>{props.profile.title}</h3>
        <div class={styles.line}>
          <span class={styles.author}>{props.profile.author}</span>
          <Show when={curve().pressure}>
            <span class={styles.pressureName}>Pressure</span>
          </Show>
          <Show when={curve().flow}>
            <span class={styles.flowName}>Flow</span>
          </Show>
        </div>
        <svg
          class={styles.curve}
          viewBox={`0 -4 ${CURVE.width} ${CURVE.height + 8}`}
          role="img"
          aria-label="Planned pressure and flow"
        >
          <path class={styles.pressure} d={curve().pressure} />
          <path class={styles.flow} d={curve().flow} />
        </svg>
        <dl class={styles.facts}>
          <Show when={props.profile.temperature}>
            {(temperature) => <Fact name="Temperature" value={`${settledNumber(temperature())}°`} />}
          </Show>
          <Show when={props.profile.targetYield}>
            {(amount) => <Fact name="Yield" value={`${settledNumber(amount())}g`} />}
          </Show>
          <Fact name="Steps" value={String(props.profile.steps.length)} />
        </dl>
        <p class={styles.notes}>{props.profile.notes}</p>
      </article>
      <Show when={command.problem()}>
        {(problem) => (
          <p role="alert" class={styles.problem}>
            {problem()}
          </p>
        )}
      </Show>
      <MainButton onPress={() => (props.onPick ? props.onPick(props.profile) : command.run())}>
        Use this profile
      </MainButton>
    </div>
  );
}

function Fact(props: { readonly name: string; readonly value: string }) {
  return (
    <div>
      <dt>{props.name}</dt>
      <dd>{props.value}</dd>
    </div>
  );
}
