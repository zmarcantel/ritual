// Says what's going on while it happens. An emulator is slow, and without this you can't tell slow from stuck.

const started = Date.now();
/** After this long without news, it says that it's still waiting, and for what. */
const STILL_WAITING_EVERY_MS = 10_000;

/** Only to stop what hangs. Everything here takes seconds. */
const STOP_AFTER_MS = 3 * 60_000;

const since = (time: number) => `${Math.round((Date.now() - time) / 1000)}s`;

/** One line, with the time since the start. */
export function say(text: string): void {
  console.log(`  [${since(started).padStart(4)}] ${text}`);
}

/** Does something, and says when it starts, that it's still going, and how it ended. */
export async function step<Result>(name: string, work: () => Promise<Result>): Promise<Result> {
  const start = Date.now();
  say(`${name}…`);
  let stop: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    stop = setTimeout(() => reject(new Error(`It didn't end: ${name}`)), STOP_AFTER_MS);
  });
  const reminder = setInterval(() => say(`  still at it after ${since(start)}: ${name}`), STILL_WAITING_EVERY_MS);
  try {
    const result = await Promise.race([work(), tooLong]);
    say(`  done in ${since(start)}: ${name}`);
    return result;
  } catch (error) {
    say(`  FAILED after ${since(start)}: ${name}`);
    throw error;
  } finally {
    clearInterval(reminder);
    clearTimeout(stop);
  }
}
