import type { Address } from "./address.ts";
import { fillIn, type Body, type RequestOptions, type Route } from "./api.ts";

/** What became of a request. */
export type Answer<R extends Route> =
  /** Decaid did it. The body can be missing even where its API says there's one. */
  | { readonly type: "ok"; readonly body: Body<R> | undefined }
  /** Decaid said no, or failed. The reason is Decaid's own words, for a log rather than for the screen. */
  | { readonly type: "refused"; readonly status: number; readonly reason: string }
  /** No answer: Decaid isn't there, the connection dropped, or it took too long. It may still have done it. */
  | { readonly type: "unreachable" }
  /** Decaid said yes, but in a way that we can't read. */
  | { readonly type: "unreadable" };

/** How long an answer can take. Decaid is on the same tablet or network, so it's normally there at once. */
export const ANSWER_LIMIT_MS = 10_000;

/** Asks Decaid for something. It never throws for what can go wrong with a request, only for a mistake in ours. */
export async function sendRequest<R extends Route>(
  address: Address,
  route: R,
  options: RequestOptions<R> | undefined,
  stopped: AbortSignal,
): Promise<Answer<R>> {
  // Which of these a route has is checked where it's called. In here, any can be missing.
  const {
    params,
    query,
    body,
    limitMs = ANSWER_LIMIT_MS,
  } = (options ?? {}) as {
    params?: Record<string, string>;
    query?: Record<string, unknown>;
    body?: unknown;
    limitMs?: number;
  };
  const [method, path] = route.split(" ") as [string, string];
  const url = address.http + fillIn(path, params) + toQuery(query);
  const content =
    body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } };

  // AbortSignal.timeout and AbortSignal.any would do this, but the oldest tablets don't have them.
  const controller = new AbortController();
  const stop = () => controller.abort();
  const limit = setTimeout(stop, limitMs);
  stopped.addEventListener("abort", stop);
  if (stopped.aborted) stop();

  let response: Response;
  let text: string;
  try {
    response = await fetch(url, { method, signal: controller.signal, ...content });
    text = await response.text();
  } catch {
    return { type: "unreachable" };
  } finally {
    clearTimeout(limit);
    stopped.removeEventListener("abort", stop);
  }

  const { ok, status } = response;
  const answer = parse(text);
  if (!ok) return { type: "refused", status, reason: reasonIn(answer) ?? `HTTP ${status}` };
  if (answer === UNREADABLE) return { type: "unreadable" };
  // The types say what Decaid documents. Whoever uses a body has to allow for it being different.
  return { type: "ok", body: (answer ?? undefined) as Body<R> | undefined };
}

function toQuery(query: Record<string, unknown> = {}): string {
  const given = Object.entries(query).filter(([, value]) => value !== undefined);
  if (given.length === 0) return "";
  return `?${new URLSearchParams(given.map(([name, value]) => [name, String(value)]))}`;
}

const UNREADABLE = Symbol("unreadable");

/** Some answers have no body, although Decaid says that they're JSON. */
function parse(text: string): unknown {
  if (text === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return UNREADABLE;
  }
}

/** Decaid explains itself in a different field from one route to the next. */
function reasonIn(answer: unknown): string | undefined {
  if (typeof answer !== "object" || answer === null) return undefined;
  const { details, message, error } = answer as Record<string, unknown>;
  return [details, message, error].find((reason) => typeof reason === "string");
}
