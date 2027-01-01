import { createSignal, For, Show } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { dateText } from "../screens/grams.ts";
import { readAnswer, readLookAnswer, type BagAnswer } from "./answer.ts";
import { PhoneSteps } from "./PhoneSteps.tsx";
import { isQuestion, questionForApp, type Asks } from "./question.ts";

/** Plain links, because those open the app if there is one. Only Gemini can't be given the question. */
const AIS = [
  { name: "Claude", link: (question: string) => `https://claude.ai/new?q=${encodeURIComponent(question)}` },
  { name: "ChatGPT", link: (question: string) => `https://chatgpt.com/?q=${encodeURIComponent(question)}` },
  { name: "Gemini", link: () => "https://gemini.google.com/chat" },
] as const;

type Wrong = Exclude<BagAnswer["type"], "bag">;
const PROBLEMS: Readonly<Record<Wrong, string>> = {
  isQuestion: "That's the question. Copy the answer instead.",
  noBag: "There's no bag in that. Copy the whole answer, from { to }.",
  noPhoto: "The AI didn't see a photo. Send it the photo, then copy its new answer.",
  nothingKnown: "Nothing about a coffee was in that answer.",
};

function whatsWrong(text: string, asks: Asks): Wrong | undefined {
  if (asks === "picture") {
    if (isQuestion(text)) return "isQuestion";
    return readLookAnswer(text) ? undefined : "noBag";
  }
  const { type } = readAnswer(text);
  return type === "bag" ? undefined : type;
}

interface Props {
  readonly asks: Asks;
  /** With an answer that has what was asked for. What it gives back is why that didn't work. */
  readonly onAnswer: (text: string) => Promise<string | undefined>;
}

/**
 * How somebody has their own AI app read a bag: ask, send a photo, and paste the answer. It's on the phone's page, and in Ritual for whoever
 * does it on the tablet.
 */
export function AskAi(props: Props) {
  const today = dateText(Date.now());
  const question = () => questionForApp(props.asks, today);
  const [canCopy, setCanCopy] = createSignal(true);
  const [answer, setAnswer] = createSignal("");
  const [problem, setProblem] = createSignal<string>();
  /** Whether it was a good answer that didn't get anywhere. */
  const [canRetry, setCanRetry] = createSignal(false);

  async function take(text: string): Promise<void> {
    setAnswer(text);
    setCanRetry(false);
    const wrong = text.trim() === "" ? undefined : whatsWrong(text, props.asks);
    setProblem(wrong && PROBLEMS[wrong]);
    if (wrong || text.trim() === "") return;
    const why = await props.onAnswer(text);
    setProblem(why);
    setCanRetry(why !== undefined);
    if (why === undefined) setAnswer("");
  }
  return (
    <PhoneSteps>
      <li>
        <h3>Ask your AI</h3>
        <p>This copies the question too. If it isn't there, paste it.</p>
        <For each={AIS}>
          {({ name, link }) => (
            <a href={link(question())} onClick={(event) => setCanCopy(copy(question(), event.currentTarget))}>
              Copy and open {name}
            </a>
          )}
        </For>
        <Show when={!canCopy()}>
          <p role="alert">The question couldn't be copied here.</p>
        </Show>
      </li>
      <li>
        <h3>Send a photo of the bag</h3>
        <p>
          {props.asks === "picture"
            ? "One of its front. Then copy the whole answer."
            : "Several are fine. The roast date is often on the bottom. Then copy the whole answer."}
        </p>
      </li>
      <li>
        <h3>Come back and paste</h3>
        <textarea
          rows={2}
          aria-label="The AI's answer"
          placeholder="Hold here, then tap Paste"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          value={answer()}
          onInput={(event) => void take(event.currentTarget.value)}
        />
        <Show when={problem()}>{(text) => <p role="alert">{text()}</p>}</Show>
        <Show when={canRetry()}>
          <Pill onPress={() => void take(answer())}>Try again</Pill>
        </Show>
      </li>
    </PhoneSteps>
  );
}

/** Decaid's pages have no HTTPS, and without that a browser only has this old way. Whether it worked. */
function copy(text: string, beside: HTMLElement): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  // Where it can't be seen, and large enough that an iPhone doesn't zoom in on it.
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  // In a sheet, nothing outside of it can have the focus.
  beside.after(field);
  field.select();
  field.setSelectionRange(0, text.length);
  const isCopied = document.execCommand("copy");
  field.remove();
  return isCopied;
}
