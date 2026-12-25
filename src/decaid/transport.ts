import type { Address } from "./address.ts";
import { fillIn, type Channel, type ChannelOptions, type RequestOptions, type Rest, type Route } from "./api.ts";
import { openChannel, type ChannelListener, type Subscription } from "./channel.ts";
import { sendRequest, type Answer } from "./request.ts";

/** The only thing in Ritual that knows how to talk to Decaid. Only the Station uses it. */
export interface Transport {
  /** Asks Decaid for something, once. What can go wrong is in the answer: it doesn't throw. */
  request<R extends Route>(route: R, ...rest: Rest<RequestOptions<R>>): Promise<Answer<R>>;
  /** Listens to a channel, connecting again whenever that's needed. */
  subscribe<C extends Channel>(
    channel: C,
    listener: ChannelListener<C>,
    ...rest: Rest<ChannelOptions<C>>
  ): Subscription<C>;
  /** Stops every channel, and gives up on every request. */
  close(): void;
}

export function createTransport(address: Address): Transport {
  const stop = new AbortController();
  const channels = new Set<{ close(): void }>();

  return {
    request: (route, ...[options]) => sendRequest(address, route, options, stop.signal),

    subscribe(channel, listener, ...[options]) {
      if (stop.signal.aborted) throw new Error(`The transport is closed, so it can't listen to ${channel}.`);
      const { params } = (options ?? {}) as { params?: Record<string, string> };
      const subscription = openChannel(`${address.ws}/${fillIn(channel, params)}`, listener);
      channels.add(subscription);
      return {
        send: (command) => subscription.send(command),
        close() {
          channels.delete(subscription);
          subscription.close();
        },
      };
    },

    close() {
      stop.abort();
      for (const channel of channels) channel.close();
      channels.clear();
    },
  };
}
