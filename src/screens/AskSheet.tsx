import { createSignal, For, untrack } from "solid-js";
import { Pill } from "../components/Pill.tsx";
import { Sheet, SheetRow } from "../components/Sheet.tsx";
import { Form, FormCaption } from "./Form.tsx";
import { Problem } from "./Problem.tsx";

interface Props<T extends string> {
  readonly title: string;
  /** What it's about, above the choices. */
  readonly about: string;
  readonly choices: readonly { readonly value: T; readonly name: string; readonly detail: string }[];
  /** The one that's likely meant. */
  readonly first: T;
  readonly problem: string | undefined;
  readonly isBusy: boolean;
  readonly onAnswer: (answer: T) => void;
  /** To the form, where nothing is lost. */
  readonly onBack: () => void;
}

/** What a form has to know before it saves. */
export function AskSheet<T extends string>(props: Props<T>) {
  const [answer, setAnswer] = createSignal<{ readonly value: T }>(untrack(() => ({ value: props.first })));
  return (
    <Sheet
      title={props.title}
      onClose={() => props.onBack()}
      actions={
        <>
          <Problem text={props.problem} />
          <Pill onPress={() => props.onBack()}>Back</Pill>
          <Pill isMain isDisabled={props.isBusy} onPress={() => props.onAnswer(answer().value)}>
            Done
          </Pill>
        </>
      }
    >
      <Form>
        <FormCaption>{props.about}</FormCaption>
        <For each={props.choices}>
          {(each) => (
            <SheetRow
              name={each.name}
              detail={each.detail}
              isChosen={answer().value === each.value}
              onPress={() => setAnswer({ value: each.value })}
            />
          )}
        </For>
      </Form>
    </Sheet>
  );
}
