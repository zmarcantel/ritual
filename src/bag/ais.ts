// The AIs that can read a bag with somebody's own key. Ritual's page asks them itself, because a plugin of Decaid's may take only 30
// seconds, and anybody on the network could use the key up through it.

import { isParts, type Parts } from "../kitchen/kept.ts";
import { isOneOf } from "../station/one-of.ts";

export type AiId = "claude" | "openai" | "google";

/** Why there's no answer. */
export type AiProblem =
  /** It doesn't take the key. */
  | "badKey"
  /** Nothing is left to pay with. */
  | "noCredit"
  /** Too much was asked at once, or it has too much to do. */
  | "busy"
  | "unreachable"
  | "failed";
export type AiAnswer =
  { readonly type: "answered"; readonly text: string } | { readonly type: "problem"; readonly problem: AiProblem };

interface Ai {
  /** As somebody knows it. */
  readonly name: string;
  /** Who makes it, and has the page for the keys. */
  readonly maker: string;
  readonly keyPage: string;
  /** What a key costs, before somebody chooses. */
  readonly about: string;
  /** Whether it takes this key. That costs nothing. */
  check(key: string): Promise<AiProblem | undefined>;
  /** `photo` is a JPEG in base64. */
  read(key: string, question: string, photo: string, signal: AbortSignal): Promise<AiAnswer>;
}

/** A search on the web can take most of a minute. */
const LONGEST_MS = 180_000;
const LONGEST_CHECK_MS = 20_000;
const SEARCHES = 3;
/** Claude pauses when it searches for long, and goes on when it's asked again. */
const PAUSES = 4;

type Headers = Readonly<Record<string, string>>;
type Reply = { readonly type: "ok"; readonly body: Parts } | { readonly type: "problem"; readonly problem: AiProblem };

async function ask(url: string, headers: Headers, body: object | undefined, signal?: AbortSignal): Promise<Reply> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener("abort", stop);
  if (signal?.aborted) stop();
  const timer = setTimeout(stop, body ? LONGEST_MS : LONGEST_CHECK_MS);
  try {
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: body ? { ...headers, "content-type": "application/json" } : headers,
      ...(body && { body: JSON.stringify(body) }),
      signal: controller.signal,
      // Where the tablet is on somebody's network is nobody's business.
      referrerPolicy: "no-referrer",
    });
    const text = await response.text();
    if (!response.ok) return { type: "problem", problem: problemIn(response.status, text) };
    const parsed: unknown = JSON.parse(text);
    return isParts(parsed) ? { type: "ok", body: parsed } : { type: "problem", problem: "failed" };
  } catch (error) {
    return { type: "problem", problem: error instanceof SyntaxError ? "failed" : "unreachable" };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

/** Each has its own way to say these. Google says 400 to a wrong key, and OpenAI says 429 when there's no credit. */
function problemIn(status: number, text: string): AiProblem {
  if (status === 402 || /credit balance|credit_balance|insufficient_quota|spend_limit/.test(text)) return "noCredit";
  if (status === 401 || status === 403 || text.includes("API_KEY_INVALID")) return "badKey";
  return status === 429 || status === 503 || status === 529 ? "busy" : "failed";
}

const listIn = (value: unknown): readonly Parts[] => (Array.isArray(value) ? value.filter(isParts) : []);
/** The text of every part of one kind. */
const textIn = (parts: readonly Parts[], type: string): string =>
  parts.flatMap(({ type: kind, text }) => (kind === type && typeof text === "string" ? [text] : [])).join("");
const answerOf = (text: string): AiAnswer =>
  text.trim() === "" ? { type: "problem", problem: "failed" } : { type: "answered", text };
const checked = async (url: string, headers: Headers): Promise<AiProblem | undefined> => {
  const reply = await ask(url, headers, undefined);
  return reply.type === "ok" ? undefined : reply.problem;
};

const CLAUDE = "https://api.anthropic.com/v1";
const claudeHeaders = (key: string): Headers => ({
  "x-api-key": key,
  "anthropic-version": "2026-10-21",
  // Without it, a web page isn't allowed to ask. It's a warning not to put one's own key on a public page, and this is somebody's own tablet.
  "anthropic-dangerous-direct-browser-access": "true",
});

const OPENAI = "https://api.openai.com/v1";
const openAiHeaders = (key: string): Headers => ({ authorization: `Bearer ${key}` });

const GOOGLE = "https://generativelanguage.googleapis.com/v1beta";
// Its documents also have `Api-Revision`, but Google refuses that from a web page.
const googleHeaders = (key: string): Headers => ({ "x-goog-api-key": key });

export const AIS: Readonly<Record<AiId, Ai>> = {
  claude: {
    name: "Claude",
    maker: "Claude",
    keyPage: "https://platform.claude.com/keys/api-keys",
    about: "Needs credit in the Claude Console, apart from a Claude plan.",
    check: (key) => checked(`${CLAUDE}/models?limit=1`, claudeHeaders(key)),
    async read(key, question, photo, signal) {
      const messages: object[] = [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: photo } },
            { type: "text", text: question },
          ],
        },
      ];
      let container: unknown;
      for (let pauses = 0; pauses <= PAUSES; pauses++) {
        const body = {
          model: "claude-opus-5-5",
          max_tokens: 16_000,
          output_config: { effort: "low" },
          tools: [{ type: "web_search_20260318", name: "web_search", max_uses: SEARCHES }],
          messages,
          ...(typeof container === "string" && { container }),
        };
        const reply = await ask(`${CLAUDE}/messages`, claudeHeaders(key), body, signal);
        if (reply.type === "problem") return reply;
        const { content, stop_reason: why } = reply.body;
        if (why !== "pause_turn") return answerOf(textIn(listIn(content), "text"));
        messages.push({ role: "assistant", content });
        if (isParts(reply.body.container)) container = reply.body.container.id;
      }
      return { type: "problem", problem: "failed" };
    },
  },
  openai: {
    name: "ChatGPT",
    maker: "OpenAI",
    keyPage: "https://platform.openai.com/api-keys",
    about: "Needs credit at OpenAI, apart from a ChatGPT plan.",
    check: (key) => checked(`${OPENAI}/models`, openAiHeaders(key)),
    async read(key, question, photo, signal) {
      const body = {
        model: "gpt-6.2-sol",
        store: false,
        tools: [{ type: "web_search" }],
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: question },
              { type: "input_image", image_url: `data:image/jpeg;base64,${photo}` },
            ],
          },
        ],
      };
      const reply = await ask(`${OPENAI}/responses`, openAiHeaders(key), body, signal);
      if (reply.type === "problem") return reply;
      const messages = listIn(reply.body.output).filter(({ type }) => type === "message");
      return answerOf(
        textIn(
          messages.flatMap(({ content }) => listIn(content)),
          "output_text",
        ),
      );
    },
  },
  google: {
    name: "Google",
    maker: "Google",
    keyPage: "https://aistudio.google.com/apikey",
    about: "A free key can't search the web, and Google uses what it's sent.",
    check: (key) => checked(`${GOOGLE}/models?pageSize=1`, googleHeaders(key)),
    async read(key, question, photo, signal) {
      const read = (tools: readonly object[]) =>
        ask(
          `${GOOGLE}/interactions`,
          googleHeaders(key),
          {
            model: "gemini-3.8-flash",
            store: false,
            ...(tools.length > 0 && { tools }),
            input: [
              { type: "text", text: question },
              { type: "image", data: photo, mime_type: "image/jpeg" },
            ],
          },
          signal,
        );
      let reply = await read([{ type: "google_search" }]);
      // Only a paid key can search, and Google doesn't say how it refuses a free one. Without it, what's on the bag can still be read.
      if (reply.type === "problem" && reply.problem !== "unreachable") reply = await read([]);
      if (reply.type === "problem") return reply;
      const steps = listIn(reply.body.steps).filter(({ type }) => type === "model_output");
      return answerOf(
        textIn(
          steps.flatMap(({ content }) => listIn(content)),
          "text",
        ),
      );
    },
  },
};

const IDS: Readonly<Record<AiId, true>> = { claude: true, openai: true, google: true };
/** In the order that somebody chooses from. */
export const AI_IDS = Object.keys(IDS) as readonly AiId[];
export const isAiId = (value: unknown): value is AiId => typeof value === "string" && isOneOf(IDS, value);

/** Only what surely isn't one, such as a sentence or an address. The AI knows better. */
export const canBeKey = (text: string): boolean => /^[\w.~+/=-]{20,400}$/.test(text) && !text.includes("://");
