/** From the end of one tap to the start of the next. */
export const DOUBLE_TAP_MS = 500;
/** In px. A finger that goes further is wiping the screen. A quick tap rolls a little. */
const STAYS_WITHIN = 30;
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
 *
 * Decaid's app is between the finger and the page, and what arrives of quick taps isn't always whole. So a tap that's canceled
 * still counts, one whose end never came doesn't spoil the next, and the browser's own double click counts as well.
 */
export function createTaps({ onTap, onDoubleTap }: { readonly onTap: () => void; readonly onDoubleTap: () => void }) {
  let down: Down | undefined;
  /** When the last tap ended. */
  let last: number | undefined;
  let wasDouble = false;

  function end({ pointerId, clientX, clientY, timeStamp }: PointerEvent): void {
    const from = down;
    if (from?.id !== pointerId) return;
    down = undefined;
    const isTap = Math.hypot(clientX - from.x, clientY - from.y) <= STAYS_WITHIN && timeStamp - from.at <= TAP_MS;
    if (!isTap) {
      last = undefined;
      return;
    }
    wasDouble = last !== undefined && from.at - last <= DOUBLE_TAP_MS;
    last = wasDouble ? undefined : timeStamp;
    if (wasDouble) onDoubleTap();
    else onTap();
  }

  return {
    wasDouble: () => wasDouble,
    handlers: {
      onPointerDown({ pointerId, isPrimary, clientX, clientY, timeStamp }: PointerEvent) {
        wasDouble = false;
        // A second finger, or a cloth.
        down = isPrimary ? { id: pointerId, x: clientX, y: clientY, at: timeStamp } : undefined;
      },
      onPointerUp: end,
      onPointerCancel: end,
      onDblClick() {
        if (wasDouble) return;
        wasDouble = true;
        last = undefined;
        onDoubleTap();
      },
    },
  };
}
