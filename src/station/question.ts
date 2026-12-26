/** Something that Decaid only tells when it's asked, and that can change. Without an answer, nothing changes. */
export function createQuestion<T>(ask: () => Promise<T | undefined>, onAnswer: (answer: T) => void) {
  let last = 0;
  return {
    /** Asks again. An answer to an earlier time that comes later than this one is old, and doesn't count. */
    async ask(): Promise<void> {
      const question = ++last;
      const answer = await ask();
      if (question === last && answer !== undefined) onAnswer(answer);
    },
    /** Ignores an answer that's on its way. */
    giveUp(): void {
      last++;
    },
  };
}
