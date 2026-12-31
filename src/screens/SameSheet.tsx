import { createSignal, For, untrack } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import type { SameAnswer, SameQuestion } from "../drink/same-coffee.ts";
import { Form, FormCaption } from "./Form.tsx";
import { Problem } from "./Problem.tsx";

interface Props {
  readonly question: SameQuestion;
  readonly problem: string | undefined;
  readonly isBusy: boolean;
  readonly onAnswer: (answer: SameAnswer) => void;
  readonly onBack: () => void;
}

interface Words {
  readonly name: string;
  readonly detail: string;
}

const inWords = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names);

function wordsFor({ about, typed, known, coffees }: SameQuestion): Readonly<Record<SameAnswer, Words>> {
  if (about === "coffee") {
    return {
      keep: { name: `Yes, it's a new bag of “${known}”`, detail: "Keeps its settings and shots" },
      change: { name: `Yes, change it to “${typed}”`, detail: "Also a new bag, with its settings and shots" },
      different: { name: "No, it's a different coffee", detail: `“${typed}” is added` },
    };
  }
  const names = coffees.map(({ name }) => name);
  const [others, also] =
    names.length === 0
      ? ["As on a coffee that you removed", "Also for its older shots"]
      : [`As on ${inWords(names)}`, `Also on ${inWords(names)}`];
  return {
    keep: { name: `Yes, keep “${known}”`, detail: others },
    change: { name: `Yes, change it to “${typed}”`, detail: also },
    different: { name: "No, it's a different roaster", detail: `“${typed}” is added` },
  };
}

/** After Add, when a name is so close to one that's there that it may be the same. */
export function SameSheet(props: Props) {
  const [answer, setAnswer] = createSignal<SameAnswer>("keep");
  const words = untrack(() => wordsFor(props.question));
  return (
    <Sheet
      title={props.question.answers.length > 1 ? `Is it the same ${props.question.about}?` : "You have it already"}
      onClose={() => props.onBack()}
      actions={
        <>
          <Problem text={props.problem} />
          <Pill onPress={() => props.onBack()}>Back</Pill>
          <Pill isMain isDisabled={props.isBusy} onPress={() => props.onAnswer(answer())}>
            Done
          </Pill>
        </>
      }
    >
      <Form>
        <FormCaption>You typed “{props.question.typed}”.</FormCaption>
        <For each={props.question.answers}>
          {(each) => (
            <SheetRow
              name={words[each].name}
              detail={words[each].detail}
              isChosen={answer() === each}
              onPress={() => setAnswer(each)}
            />
          )}
        </For>
      </Form>
    </Sheet>
  );
}
