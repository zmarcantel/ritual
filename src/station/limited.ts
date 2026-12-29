/** Five a second: often enough to follow a dial, and few enough for Decaid, which writes a whole recipe for some of them. */
export const SEND_EVERY_MS = 200;

/**
 * For whatever a dial changes. The first time it's asked, it sends at once, because whoever pressed a button may leave right after it.
 * After that it's at most once every `SEND_EVERY_MS`, and never two at a time. `send` has to send what's the latest by then, so nothing
 * is lost: what was asked for in between is in it too. It gives back `undefined` if there's nothing to send, and then nobody has to wait.
 */
export function createLimited(send: () => Promise<unknown> | undefined): () => void {
  let isBusy = false;
  let isAsked = false;
  async function run(): Promise<void> {
    isBusy = true;
    // One tap can make several changes.
    await Promise.resolve();
    do {
      isAsked = false;
      const pause = new Promise((resolve) => setTimeout(resolve, SEND_EVERY_MS));
      try {
        const sending = send();
        if (!sending) continue;
        await sending;
      } catch (error) {
        // A mistake of ours, which mustn't stop everything after it.
        console.error("Sending a change failed:", error);
      }
      await pause;
    } while (isAsked);
    isBusy = false;
  }
  return () => {
    isAsked = true;
    if (!isBusy) void run();
  };
}
