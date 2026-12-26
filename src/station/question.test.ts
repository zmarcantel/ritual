import { expect, test, vi } from "vitest";
import { createQuestion } from "./question.ts";

test("only the answer to the last question counts, and none that comes after giving up", async () => {
  const answers: ((answer: string | undefined) => void)[] = [];
  const onAnswer = vi.fn<(answer: string) => void>();
  const question = createQuestion(() => new Promise<string | undefined>((resolve) => answers.push(resolve)), onAnswer);
  const asked = [question.ask(), question.ask()];
  answers[1]!("new");
  answers[0]!("old");
  await Promise.all(asked);
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith("new");

  const noAnswer = question.ask();
  answers[2]!(undefined);
  await noAnswer;
  const late = question.ask();
  question.giveUp();
  answers[3]!("late");
  await late;
  expect(onAnswer).toHaveBeenCalledOnce();
});
