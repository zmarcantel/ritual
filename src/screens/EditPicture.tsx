import { createMemo, createSignal, Match, Show, Switch, untrack } from "solid-js";
import type { AiId } from "../bag/ais.ts";
import { readLookAnswer } from "../bag/answer.ts";
import { AskAi } from "../bag/AskAi.tsx";
import { problemText, useReader } from "../bag/reader.ts";
import { BagPicture } from "../components/BagPicture.tsx";
import { Pill } from "../components/Pill.tsx";
import { Segments } from "../components/Segments.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Swatches } from "../components/Swatches.tsx";
import { Switch as OnOff } from "../components/Switch.tsx";
import { changed, colorsWith, plainLook, type BagChanges, type LabelChoice } from "../drink/bag-editing.ts";
import { wordsOn } from "../drink/bag-words.ts";
import type { BagLook, PackageShape } from "../station/bag-look.ts";
import type { Coffee } from "../station/coffees.ts";
import { useStation } from "../station/context.ts";
import { CodeForPhone } from "./CodeForPhone.tsx";
import { createSaving } from "./coffee-text.ts";
import { ConnectAi } from "./ConnectAi.tsx";
import styles from "./EditPicture.module.css";
import { PhotographBag } from "./PhotographBag.tsx";
import { Problem } from "./Problem.tsx";
import { Option } from "./Settings.tsx";
import { WebSearch } from "./WebSearch.tsx";

interface Props {
  readonly coffee: Coffee;
  readonly onClose: () => void;
}

const TITLE = "Bag picture";
const SHAPES: readonly { readonly value: PackageShape; readonly name: string }[] = [
  { value: "bag", name: "Bag" },
  { value: "box", name: "Box" },
  { value: "tin", name: "Tin" },
];
const LABELS: readonly { readonly value: LabelChoice; readonly name: string }[] = [
  { value: "none", name: "No" },
  { value: "rectangle", name: "Square" },
  { value: "arch", name: "Arch" },
  { value: "circle", name: "Round" },
];

/** Changes what a coffee's bag looks like, by hand or with another photo. The coffee's details stay as they are. */
export function EditPicture(props: Props) {
  const { coffees } = useStation();
  const reader = useReader();
  /** Before the changes: what it has, or what the last photo showed. */
  const [before, setBefore] = createSignal<BagLook>(untrack(() => props.coffee.look ?? plainLook(props.coffee)));
  const [changes, setChanges] = createSignal<BagChanges>({});
  const look = createMemo(() => changed(before(), changes()));
  const change = (part: BagChanges) => setChanges((now) => ({ ...now, ...part }));
  const [at, setAt] = createSignal<"edit" | "photo" | "web" | "ai">("edit");
  const backToEdit = () => setAt("edit");
  function take(found: BagLook): void {
    setBefore(found);
    setChanges({});
    backToEdit();
  }
  async function read(photo: string, signal: AbortSignal, ai: AiId): Promise<string | undefined> {
    const answer = await reader.look(photo, props.coffee, signal);
    if (signal.aborted) return undefined;
    if (answer.type === "problem") return problemText(answer.problem, ai);
    if (answer.type === "noBag")
      return at() === "web"
        ? "No bag could be seen in that photo."
        : "No bag could be seen in that photo. Go closer, and keep it still.";
    take(answer.look);
    return undefined;
  }
  const saving = createSaving(
    () => coffees.changeLook(props.coffee.id, untrack(look)),
    () => props.onClose(),
  );
  const removing = createSaving(
    () => coffees.changeLook(props.coffee.id, undefined),
    () => props.onClose(),
  );
  const isBusy = () => saving.isBusy() || removing.isBusy();
  const words = () => wordsOn(look(), props.coffee);
  return (
    <Switch>
      <Match when={at() === "ai"}>
        <ConnectAi done="Take a photo" onClose={() => setAt("photo")} />
      </Match>
      <Match when={at() === "web" && reader.connected?.ai}>
        {(ai) => (
          <WebSearch
            coffee={props.coffee}
            ai={ai()}
            read={(photo, signal) => read(photo, signal, ai())}
            onPhoto={() => setAt("photo")}
            onClose={backToEdit}
          />
        )}
      </Match>
      <Match when={at() === "photo" && reader.connected?.ai}>
        {(ai) => (
          <PhotographBag
            title={TITLE}
            ai={ai()}
            read={(photo, signal) => read(photo, signal, ai())}
            onChangeAi={() => setAt("ai")}
            onClose={backToEdit}
          />
        )}
      </Match>
      <Match when={at() === "photo"}>
        <WithApp onLook={take} onClose={backToEdit} />
      </Match>
      <Match when={true}>
        <Sheet
          title={TITLE}
          onClose={() => props.onClose()}
          actions={
            <>
              <div class={styles.first}>
                <Pill isDisabled={isBusy()} onPress={() => setAt("photo")}>
                  New photo
                </Pill>
                <Show when={reader.connected}>
                  <Pill isDisabled={isBusy()} onPress={() => setAt("web")}>
                    Web search
                  </Pill>
                </Show>
              </div>
              <Problem text={saving.problem() ?? removing.problem()} />
              <Pill onPress={() => props.onClose()}>Cancel</Pill>
              <Pill isMain isDisabled={isBusy()} onPress={saving.run}>
                Save
              </Pill>
            </>
          }
        >
          <div class={styles.editor}>
            <div class={styles.picture}>
              <BagPicture look={look()} brand={words().brand} name={words().name} width={148} />
              <Show when={props.coffee.look}>
                <Pill isRisky isDisabled={isBusy()} onPress={removing.run}>
                  Remove
                </Pill>
              </Show>
            </div>
            <div>
              <Option name="Shape">
                <Segments
                  label="Shape"
                  choices={SHAPES}
                  chosen={look().shape}
                  onChoose={(shape) => change({ shape })}
                />
              </Option>
              <Option name="Color">
                <Swatches
                  label="Color"
                  choices={colorsWith(before().color)}
                  chosen={look().color}
                  onChoose={(color) => change({ color })}
                />
              </Option>
              <Option name="Label">
                <Segments
                  label="Label"
                  choices={LABELS}
                  chosen={look().label?.shape ?? "none"}
                  onChoose={(label) => change({ label })}
                />
              </Option>
              <Show when={look().label}>
                {(label) => (
                  <Option name="Label color">
                    <Swatches
                      label="Label color"
                      choices={colorsWith(before().label?.color)}
                      chosen={label().color}
                      onChoose={(labelColor) => change({ labelColor })}
                    />
                  </Option>
                )}
              </Show>
              <Show when={before().art.length + before().areas.length > 0}>
                <Option name="Illustration">
                  <OnOff
                    label="Illustration"
                    hidesLabel
                    isOn={changes().hasArt ?? true}
                    onChange={(hasArt) => change({ hasArt })}
                  />
                </Option>
              </Show>
            </div>
          </div>
        </Sheet>
      </Match>
    </Switch>
  );
}

interface WithAppProps {
  readonly onLook: (look: BagLook) => void;
  readonly onClose: () => void;
}

/** With somebody's own AI app, on their phone or here. */
function WithApp(props: WithAppProps) {
  const station = useStation();
  const address = untrack(() => station.decaid?.address);
  const [isHere, setIsHere] = createSignal(address === undefined);
  function take(text: string): void {
    const look = readLookAnswer(text);
    // The phone's page only passes on what can be read, but anything on the network can write there.
    if (look) props.onLook(look);
  }
  async function takeHere(text: string): Promise<undefined> {
    take(text);
  }
  return (
    <Sheet title={TITLE} onClose={() => props.onClose()} actions={<Pill onPress={() => props.onClose()}>Cancel</Pill>}>
      <Switch>
        <Match when={isHere()}>
          <AskAi asks="picture" onAnswer={takeHere} />
        </Match>
        <Match when={address}>
          {(where) => (
            <CodeForPhone
              address={where()}
              about="Use your phone to add a photo of the bag."
              wanted={(visit) => ({ type: "bag", visit, asks: "picture" })}
              meanwhile="Go on with your phone. The picture appears here by itself."
              onAnswer={take}
              onHere={() => setIsHere(true)}
            />
          )}
        </Match>
      </Switch>
    </Sheet>
  );
}
