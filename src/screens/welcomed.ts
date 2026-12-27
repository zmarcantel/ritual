import { createSignal } from "solid-js";

/** Where this tablet remembers it. */
export const WELCOMED_KEY = "ritual.welcomed";

/** Whether somebody has been through first-time setup on this tablet. */
export function createWelcomed() {
  const [isWelcomed, setIsWelcomed] = createSignal(remembered());
  return {
    get isWelcomed() {
      return isWelcomed();
    },
    finish(): void {
      setIsWelcomed(true);
      try {
        localStorage.setItem(WELCOMED_KEY, "yes");
      } catch {
        // Then it's asked again the next time.
      }
    },
  };
}

function remembered(): boolean {
  try {
    return localStorage.getItem(WELCOMED_KEY) !== null;
  } catch {
    return false;
  }
}
