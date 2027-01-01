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
  /** None of the chosen kind, for this key. */
  | "noModel"
  | "unreachable"
  | "failed";
export type AiAnswer =
  { readonly type: "answered"; readonly text: string } | { readonly type: "problem"; readonly problem: AiProblem };

export interface AiRequest {
  readonly question: string;
  /** A JPEG in base64, if it's about one. */
  readonly photo: string | undefined;
  readonly web: WebUse;
}

/** What it may do on the web. Each takes longer and costs more than the one before. */
export type WebUse =
  | "none"
  /** For what isn't in the photo. */
  | "search"
  /** As quickly as possible, for the address of a page. */
  | "findPage"
  /** Also open the pages that it finds: a search alone doesn't say which photos are on them. */
  | "open";

/** A kind of model and never a version, so that Ritual doesn't get old. */
export type ModelId = "haiku" | "sonnet" | "opus" | "luna" | "sol" | "flash" | "pro";
type Found =
  | { readonly type: "ok"; readonly versions: readonly string[] }
  | { readonly type: "problem"; readonly problem: AiProblem };
export interface AiModel {
  readonly value: ModelId;
  readonly name: string;
  /** Its versions as the AI calls them, the newest first. */
  find(key: string, signal: AbortSignal): Promise<Found>;
}

export interface Ai {
  /** As somebody knows it. */
  readonly name: string;
  /** Who makes it, and has the page for the keys. */
  readonly maker: string;
  readonly keyPage: string;
  /** What a key costs, before somebody chooses. */
  readonly about: string;
  /** Whether it takes this key. That costs nothing. */
  check(key: string): Promise<AiProblem | undefined>;
  /** From the cheapest. The first is used until somebody chooses: it's enough to read what's on a bag. */
  readonly models: readonly [AiModel, ...AiModel[]];
  read(key: string, version: string, request: AiRequest, signal: AbortSignal): Promise<AiAnswer>;
}

/** With a version too new for Ritual, the one before it may still do. */
const VERSIONS = 2;

/** Reads a photo with the newest model of the chosen kind. */
export async function readWith(
  ai: Ai,
  model: AiModel,
  key: string,
  request: AiRequest,
  signal: AbortSignal,
): Promise<AiAnswer> {
  const found = await model.find(key, signal);
  if (found.type === "problem") return found;
  let answer: AiAnswer = { type: "problem", problem: "noModel" };
  for (const version of found.versions.slice(0, VERSIONS)) {
    answer = await ai.read(key, version, request, signal);
    // Any other problem is the same with every version.
    if (answer.type === "answered" || answer.problem !== "failed") return answer;
  }
  return answer;
}

/** A search on the web can take most of a minute. */
const LONGEST_MS = 180_000;
const LONGEST_CHECK_MS = 20_000;
const SEARCHES = 3;
/** To find one page. */
const SEARCHES_FOR_PAGE = 2;
const PAGES = 2;
/** Of each page, in tokens. The photos of a product come early. */
const LONGEST_PAGE = 20_000;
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

/** The models that a key can use. Both Claude and OpenAI give the newest first. */
async function versionsIn(
  url: string,
  headers: Headers,
  signal: AbortSignal,
  isOne: (model: Parts) => boolean,
): Promise<Found> {
  const reply = await ask(url, headers, undefined, signal);
  if (reply.type === "problem") return reply;
  const versions = listIn(reply.body.data).flatMap((model) =>
    typeof model.id === "string" && isOne(model) ? [model.id] : [],
  );
  return { type: "ok", versions };
}

const CLAUDE = "https://api.anthropic.com/v1";
const claudeHeaders = (key: string): Headers => ({
  "x-api-key": key,
  "anthropic-version": "2026-10-21",
  // Without it, a web page isn't allowed to ask. It's a warning not to put one's own key on a public page, and this is somebody's own tablet.
  "anthropic-dangerous-direct-browser-access": "true",
});

function claudeTools(web: WebUse): readonly object[] {
  const search = { type: "web_search_20260318", name: "web_search" };
  if (web === "none") return [];
  if (web === "search") return [{ ...search, max_uses: SEARCHES }];
  // Called directly, because otherwise Claude first writes a program that reads the page.
  const allowed_callers = ["direct"];
  const quick = { ...search, max_uses: SEARCHES_FOR_PAGE, allowed_callers };
  if (web === "findPage") return [quick];
  return [
    quick,
    {
      type: "web_fetch_20260318",
      name: "web_fetch",
      max_uses: PAGES,
      max_content_tokens: LONGEST_PAGE,
      allowed_callers,
    },
  ];
}

const claudeModel = (value: ModelId, name: string): AiModel => ({
  value,
  name,
  find: (key, signal) =>
    versionsIn(`${CLAUDE}/models?limit=1000`, claudeHeaders(key), signal, ({ line }) => line === value),
});

const OPENAI = "https://api.openai.com/v1";
const openAiHeaders = (key: string): Headers => ({ authorization: `Bearer ${key}` });

const openAiModel = (value: ModelId, name: string): AiModel => ({
  value,
  name,
  // Such as "gpt-6-luna". Nothing else in its list says what kind it is.
  find: (key, signal) =>
    versionsIn(
      `${OPENAI}/models`,
      openAiHeaders(key),
      signal,
      ({ id }) => typeof id === "string" && /^gpt-[\d.]+-([a-z]+)$/.exec(id)?.[1] === value,
    ),
});

const GOOGLE = "https://generativelanguage.googleapis.com/v1beta";
// Its documents also have `Api-Revision`, but Google refuses that from a web page.
const googleHeaders = (key: string): Headers => ({ "x-goog-api-key": key });

/** Google has a name of its own for the newest of each. */
const googleModel = (value: ModelId, name: string): AiModel => ({
  value,
  name,
  find: async () => ({ type: "ok", versions: [`gemini-${value}-latest`] }),
});

export const AIS: Readonly<Record<AiId, Ai>> = {
  claude: {
    name: "Claude",
    maker: "Claude",
    keyPage: "https://platform.claude.com/keys/api-keys",
    about: "Needs credit in the Claude Console, apart from a Claude plan.",
    models: [claudeModel("haiku", "Haiku"), claudeModel("sonnet", "Sonnet"), claudeModel("opus", "Opus")],
    check: (key) => checked(`${CLAUDE}/models?limit=1`, claudeHeaders(key)),
    async read(key, version, { question, photo, web }, signal) {
      const tools = claudeTools(web);
      const messages: object[] = [
        {
          role: "user",
          content: [
            ...(photo === undefined
              ? []
              : [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: photo } }]),
            { type: "text", text: question },
          ],
        },
      ];
      let container: unknown;
      for (let pauses = 0; pauses <= PAUSES; pauses++) {
        const body = {
          model: version,
          max_tokens: 16_000,
          output_config: { effort: "low" },
          ...(tools.length > 0 && { tools }),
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
    models: [openAiModel("luna", "Luna"), openAiModel("sol", "Sol")],
    check: (key) => checked(`${OPENAI}/models`, openAiHeaders(key)),
    async read(key, version, { question, photo, web }, signal) {
      const body = {
        model: version,
        store: false,
        // Its search opens pages too.
        ...(web !== "none" && { tools: [{ type: "web_search" }] }),
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: question },
              ...(photo === undefined ? [] : [{ type: "input_image", image_url: `data:image/jpeg;base64,${photo}` }]),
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
    models: [googleModel("flash", "Flash"), googleModel("pro", "Pro")],
    check: (key) => checked(`${GOOGLE}/models?pageSize=1`, googleHeaders(key)),
    async read(key, version, { question, photo, web }, signal) {
      const read = (tools: readonly object[]) =>
        ask(
          `${GOOGLE}/interactions`,
          googleHeaders(key),
          {
            model: version,
            store: false,
            ...(tools.length > 0 && { tools }),
            input: [
              { type: "text", text: question },
              ...(photo === undefined ? [] : [{ type: "image", data: photo, mime_type: "image/jpeg" }]),
            ],
          },
          signal,
        );
      let reply = await read([
        ...(web === "none" ? [] : [{ type: "google_search" }]),
        ...(web === "open" ? [{ type: "url_context" }] : []),
      ]);
      // Only a paid key can search, and Google doesn't say how it refuses a free one. Without it, what's on the bag can still be read.
      if (web === "search" && reply.type === "problem" && reply.problem !== "unreachable") reply = await read([]);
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

/** The chosen model, or the cheapest if that AI has no such thing. */
export const modelOf = (ai: AiId, chosen: unknown): AiModel =>
  AIS[ai].models.find(({ value }) => value === chosen) ?? AIS[ai].models[0];

/** Only what surely isn't one, such as a sentence or an address. The AI knows better. */
export const canBeKey = (text: string): boolean => /^[\w.~+/=-]{20,400}$/.test(text) && !text.includes("://");
