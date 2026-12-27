/** Two taps within this are one double tap. */
export const DOUBLE_TAP_MS = 400;
/** In px. A finger that goes further is wiping the screen. */
const STAYS_WITHIN = 16;
/** A finger that stays for longer isn't tapping. */
const TAP_MS = 500;

interface Down {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly at: number;
}

/**
 * Tells a tap from a double tap and from a wipe, anywhere on an element. Both taps count: `onTap` comes at once, without
 * waiting for a second one. `wasDouble` is for a button that the second one happened to hit.
 */
export function createTaps({ onTap, onDoubleTap }: { readonly onTap: () => void; readonly onDoubleTap: () => void }) {
  let down: Down | undefined;
  let last: number | undefined;
  let wasDouble = false;
  return {
    wasDouble: () => wasDouble,
    handlers: {
      onPointerDown({ pointerId, clientX, clientY, timeStamp }: PointerEvent) {
        wasDouble = false;
        // A second finger, or a cloth.
        down = down ? undefined : { id: pointerId, x: clientX, y: clientY, at: timeStamp };
      },
      onPointerUp({ pointerId, clientX, clientY, timeStamp }: PointerEvent) {
        const from = down;
        down = undefined;
        if (from?.id !== pointerId) return;
        const isTap = Math.hypot(clientX - from.x, clientY - from.y) <= STAYS_WITHIN && timeStamp - from.at <= TAP_MS;
        if (!isTap) {
          last = undefined;
          return;
        }
        wasDouble = last !== undefined && timeStamp - last <= DOUBLE_TAP_MS;
        last = wasDouble ? undefined : timeStamp;
        if (wasDouble) onDoubleTap();
        else onTap();
      },
      onPointerCancel() {
        down = undefined;
        last = undefined;
      },
    },
  };
}
