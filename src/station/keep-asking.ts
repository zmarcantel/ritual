/** How long to wait before asking again when there's no answer, such as while the machine is still starting up. */
export const ASK_AGAIN_MS = 1_000;

/** Asks until there's an answer, and passes that on. The returned function gives up, even on an answer that's on its way. */
export function keepAsking<T>(ask: () => Promise<T | undefined>, onAnswer: (answer: T) => void): () => void {
  let hasStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function tryOnce(): Promise<void> {
    const answer = await ask();
    if (hasStopped) return;
    if (answer !== undefined) onAnswer(answer);
    else timer = setTimeout(() => void tryOnce(), ASK_AGAIN_MS);
  }
  void tryOnce();

  return () => {
    hasStopped = true;
    clearTimeout(timer);
  };
}
