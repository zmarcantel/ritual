import type { Channel, Command, Message } from "./api.ts";

export interface ChannelListener<C extends Channel> {
  onMessage(message: Message<C>): void;
  /** It's connected, for the first time or again. */
  onOpen?(): void;
  /** The connection is gone, so Decaid is too. It's already trying again. */
  onClose?(): void;
}

export interface Subscription<C extends Channel> {
  /** Whether it could be sent. While there's no connection it can't, and isn't kept for later. */
  send(command: Command<C>): boolean;
  /** Stops listening, for good. */
  close(): void;
}

/** How long to wait before each try. The last one is for every try after it. */
export const RETRY_AFTER_MS = [250, 500, 1_000, 2_000, 5_000] as const;
const LONGEST_WAIT_MS = 5_000;
/**
 * How long one try can take, before it's dropped for the next. It never stops trying. Without this, a try that gets no
 * answer could hold up the others for minutes.
 */
export const CONNECT_LIMIT_MS = 5_000;

/**
 * Listens to a channel, and connects again whenever the connection is lost, until it's closed.
 *
 * A channel that's open but silent isn't lost: that's what Decaid's are like while there's no machine.
 */
export function openChannel<C extends Channel>(url: string, listener: ChannelListener<C>): Subscription<C> {
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  function connect() {
    const current = new WebSocket(url);
    socket = current;
    let isOpen = false;
    timer = setTimeout(lose, CONNECT_LIMIT_MS);

    current.addEventListener("open", () => {
      if (socket !== current) return;
      isOpen = true;
      clearTimeout(timer);
      // Only once it has lasted, or a Decaid that accepts and then hangs up would be asked again without a pause.
      timer = setTimeout(() => (failures = 0), LONGEST_WAIT_MS);
      listener.onOpen?.();
    });
    current.addEventListener("message", ({ data }) => {
      if (socket !== current) return;
      const message = parse(data);
      if (message) listener.onMessage(message as Message<C>);
      else console.error(`Decaid sent something on ${url} that we can't read:`, data);
    });
    current.addEventListener("close", lose);
    // Always followed by a close, which says enough. In tests, though, an error that nobody listens for is thrown.
    current.addEventListener("error", () => {});

    function lose() {
      if (socket !== current) return;
      socket = undefined;
      clearTimeout(timer);
      current.close();
      timer = setTimeout(connect, RETRY_AFTER_MS[failures] ?? LONGEST_WAIT_MS);
      failures++;
      if (isOpen) listener.onClose?.();
    }
  }

  connect();
  return {
    send(command) {
      if (socket?.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify(command));
      return true;
    },
    close() {
      const last = socket;
      socket = undefined;
      clearTimeout(timer);
      last?.close();
    },
  };
}

/** Every message on Decaid's channels is an object. */
function parse(data: unknown): object | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const message: unknown = JSON.parse(data);
    return typeof message === "object" && message !== null && !Array.isArray(message) ? message : undefined;
  } catch {
    return undefined;
  }
}
