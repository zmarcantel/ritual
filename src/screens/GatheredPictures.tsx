import { createEffect, createSignal, For, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { TextField } from "../components/TextField.tsx";
import { useKitchen } from "../kitchen/kitchen.ts";
import type { ShownPainting } from "../kitchen/gathered.ts";
import { AT_A_TIME, useGatherings, type Problem } from "../pictures/gathering.ts";
import { paintingWith } from "../pictures/paintings.ts";
import { useStation } from "../station/context.ts";
import styles from "./GatheredPictures.module.css";
import { KeptPicture } from "./KeptPicture.tsx";
import { Option } from "./Settings.tsx";

const WHY: Readonly<Record<Problem, string>> = {
  unreachable: "No answer. Is the tablet on the internet?",
  notShared: "This site doesn't let Ritual keep its pictures. Try another link.",
  notAPicture: "That's not a picture. The link has to lead to the picture itself, not to a page with it.",
  refused: "The site says there's no picture here.",
  notKept: "Decaid couldn't keep the pictures.",
  nothingLeft: "You've hidden every painting.",
  notALink: "That's not a link.",
};

/** Nothing comes from the museum before somebody asks for it. */
export function Paintings() {
  const { paintings } = useKitchen();
  const { paintings: gathering } = useGatherings();
  const station = useStation();
  const [open, setOpen] = createSignal<ShownPainting>();
  const isBusy = () => gathering.count !== undefined;
  const news = () => {
    if (gathering.count !== undefined) return `Getting them… ${gathering.count} of ${AT_A_TIME}`;
    // A site that doesn't share is something to try another link for, and here there's none.
    if (gathering.problem === "notShared" || gathering.problem === "refused") return "The museum didn't send any.";
    if (gathering.problem) return WHY[gathering.problem];
    return paintings.now.since === undefined ? `${AT_A_TIME} at a time, about 25MB. Then they need no internet` : "";
  };
  return (
    <>
      <Option name="From The Met in New York" about={news()}>
        <Pill isDisabled={isBusy()} onPress={() => void gathering.renew()}>
          {paintings.now.since === undefined ? "Get paintings" : "Get new ones now"}
        </Pill>
      </Option>
      <Show when={paintings.now.shown.length > 0}>
        <div class={styles.pictures}>
          <For each={paintings.now.shown} keyed={({ photo }) => photo}>
            {(shown) => (
              <button
                type="button"
                aria-label={paintingWith(shown().painting)?.title ?? "Painting"}
                onClick={() => setOpen(shown())}
              >
                <KeptPicture of={station.paintings} id={shown().photo} size="small" />
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show when={paintings.now.hidden.length > 0}>
        <Option name="Hidden paintings" about={`${paintings.now.hidden.length}`}>
          <Pill onPress={() => gathering.showAllAgain()}>Allow them again</Pill>
        </Option>
      </Show>
      <Show when={open()}>
        {(shown) => (
          <Sheet
            title={paintingWith(shown().painting)?.title ?? "Painting"}
            onClose={() => setOpen(undefined)}
            actions={
              <Pill
                onPress={() => {
                  void gathering.hide(shown().painting);
                  setOpen(undefined);
                }}
              >
                Don't show again
              </Pill>
            }
          >
            <div class={styles.whole}>
              <KeptPicture of={station.paintings} id={shown().photo} size="large" />
              <Show when={paintingWith(shown().painting)}>
                {(painting) => (
                  <p>
                    {painting().artist}, {painting().year}
                  </p>
                )}
              </Show>
            </div>
          </Sheet>
        )}
      </Show>
    </>
  );
}

export function LinkedPictures() {
  const { link } = useKitchen();
  const { link: gathering } = useGatherings();
  const station = useStation();
  const [typed, setTyped] = createSignal("");
  createEffect(
    () => link.now.address,
    (address) => void setTyped(address),
  );
  const isSame = () => typed().trim() === link.now.address;
  const news = () => {
    if (gathering.count !== undefined) return `Trying it… ${gathering.count} so far`;
    if (gathering.problem) return WHY[gathering.problem];
    const count = station.linked.all?.length ?? 0;
    if (link.now.since === undefined || !isSame()) return "To a picture, or one that gives another each time";
    return count === 1 ? "It works, with always the same picture" : `It works, with ${count} pictures`;
  };
  return (
    <>
      <div class={styles.link}>
        <TextField label="Link" kind="link" placeholder="https://" value={typed()} onInput={setTyped} />
        <Pill
          isDisabled={gathering.count !== undefined || typed().trim() === ""}
          onPress={() => void gathering.renew(typed())}
        >
          {link.now.since !== undefined && isSame() ? "Get new ones now" : "Try it"}
        </Pill>
        <p role="status">{news()}</p>
      </div>
      <Show when={(station.linked.all ?? []).length > 0}>
        <div class={styles.pictures}>
          <For each={station.linked.all ?? []}>
            {(id) => (
              <span>
                <KeptPicture of={station.linked} id={id} size="small" />
              </span>
            )}
          </For>
        </div>
      </Show>
    </>
  );
}
