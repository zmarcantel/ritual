import { untrack } from "solid-js";
import type { CascadeAnswer, CascadeQuestion, SameAnswer, SameQuestion } from "../drink/same-coffee.ts";
import { AskSheet } from "./AskSheet.tsx";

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
  const { question, words } = untrack(() => ({ question: props.question, words: wordsFor(props.question) }));
  return (
    <AskSheet
      title={question.answers.length > 1 ? `Is it the same ${question.about}?` : "You have it already"}
      about={`You typed “${question.typed}”.`}
      choices={question.answers.map((value) => ({ value, ...words[value] }))}
      first="keep"
      problem={props.problem}
      isBusy={props.isBusy}
      onAnswer={(answer) => props.onAnswer(answer)}
      onBack={() => props.onBack()}
    />
  );
}

/** After Edit, when a roaster that was changed has other coffees. */
export function CascadeSheet(
  props: Omit<Props, "question" | "onAnswer"> & {
    readonly question: CascadeQuestion;
    readonly onAnswer: (answer: CascadeAnswer) => void;
  },
) {
  const { name, from, to, others, first } = untrack(() => props.question);
  return (
    <AskSheet<CascadeAnswer>
      title="Change the roaster?"
      about={`From “${from}” to “${to}”.`}
      choices={[
        { value: "all", name: "For all of its coffees", detail: `Also ${inWords(others.map((each) => each.name))}` },
        { value: "one", name: `Only for ${name}`, detail: `Some older shots may stay with ${from}` },
      ]}
      first={first}
      problem={props.problem}
      isBusy={props.isBusy}
      onAnswer={(answer) => props.onAnswer(answer)}
      onBack={() => props.onBack()}
    />
  );
}
