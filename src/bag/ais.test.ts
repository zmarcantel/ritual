// What's asked of each AI, and what its answers mean. The errors are what they really say to a wrong key, on 2026-12-31. The answers are as
// in their documents: none was asked for real.

import { afterEach, expect, test, vi } from "vitest";
import {
  AI_IDS,
  AIS,
  canBeKey,
  modelOf,
  readWith,
  type AiId,
  type AiProblem,
  type AiRequest,
  type ModelId,
} from "./ais.ts";

const KEY = "a-made-up-key-0123456789";
const PHOTO = "cGhvdG8=";
const REQUEST: AiRequest = { question: "The question", photo: PHOTO, web: "search" };
afterEach(() => vi.unstubAllGlobals());

interface Asked {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Readonly<Record<string, unknown>> | undefined;
}
/** Answers in turn, and the last one from then on. */
function answers(...all: readonly (readonly [status: number, body: unknown])[]): Asked[] {
  const asked: Asked[] = [];
  const answer = async (url: string, { headers, body }: { headers: Record<string, string>; body?: string }) => {
    const [status, text] = all[Math.min(asked.length, all.length - 1)]!;
    asked.push({ url, headers, body: body === undefined ? undefined : JSON.parse(body) });
    return new Response(typeof text === "string" ? text : JSON.stringify(text), { status });
  };
  vi.stubGlobal("fetch", answer);
  return asked;
}
const signal = new AbortController().signal;
const read = (ai: AiId) => AIS[ai].read(KEY, "a-model", REQUEST, signal);
const readNewest = (ai: AiId, model?: ModelId) => readWith(AIS[ai], modelOf(ai, model), KEY, REQUEST, signal);

const ANSWERS: Readonly<Record<AiId, unknown>> = {
  claude: {
    stop_reason: "end_turn",
    content: [
      { type: "thinking", thinking: "" },
      { type: "server_tool_use", name: "web_search" },
      { type: "text", text: "{ an" },
      { type: "text", text: "swer }" },
    ],
  },
  openai: {
    output: [
      { type: "web_search_call", status: "completed" },
      { type: "message", content: [{ type: "output_text", text: "{ answer }" }] },
    ],
  },
  google: {
    status: "completed",
    steps: [
      { type: "thought", content: [{ type: "text", text: "Hm" }] },
      { type: "model_output", content: [{ type: "text", text: "{ answer }" }] },
    ],
  },
};

test.for(AI_IDS)("%s gets the photo and the question, and may search", async (ai) => {
  const asked = answers([200, ANSWERS[ai]]);
  expect(await read(ai)).toEqual({ type: "answered", text: "{ answer }" });
  expect(asked).toHaveLength(1);
  const { url, headers, body } = asked[0]!;
  const sent = JSON.stringify(body);
  for (const part of ["a-model", PHOTO, "The question", "search"]) expect(sent).toContain(part);
  // The key is in a header, because an address can end up in somebody's logs.
  expect(Object.values(headers).some((value) => value.includes(KEY))).toBe(true);
  expect(url + sent).not.toContain(KEY);
});

test.for(AI_IDS)("%s doesn't search if it isn't asked to", async (ai) => {
  const asked = answers([403, {}], [200, ANSWERS[ai]]);
  const ask = () => AIS[ai].read(KEY, "a-model", { ...REQUEST, web: "none" }, signal);
  // Google isn't asked twice then, because there's nothing to leave out.
  expect(await ask()).toEqual({ type: "problem", problem: "badKey" });
  expect(await ask()).toEqual({ type: "answered", text: "{ answer }" });
  for (const { body } of asked) expect(JSON.stringify(body)).not.toContain("search");
});

test.for<[AiId, readonly string[]]>([
  ["claude", ["web_search_20260318", "web_fetch_20260318"]],
  ["openai", ["web_search"]],
  ["google", ["google_search", "url_context"]],
])("%s opens pages without a photo", async ([ai, tools]) => {
  const asked = answers([403, {}], [200, ANSWERS[ai]]);
  const ask = () => AIS[ai].read(KEY, "a-model", { question: "Where?", photo: undefined, web: "open" }, signal);
  // Without the web there's nothing to find, so it isn't asked again without it.
  expect(await ask()).toEqual({ type: "problem", problem: "badKey" });
  expect(await ask()).toEqual({ type: "answered", text: "{ answer }" });
  expect(asked).toHaveLength(2);
  const { tools: sent, ...rest } = asked[1]!.body!;
  expect((sent as readonly { type: string }[]).map(({ type }) => type)).toEqual(tools);
  expect(JSON.stringify(rest)).not.toMatch(/image/);
});

test("to find a page, Claude only searches, and does that itself", async () => {
  const asked = answers([200, ANSWERS.claude]);
  await AIS.claude.read(KEY, "a-model", { question: "Where?", photo: undefined, web: "findPage" }, signal);
  expect(asked[0]!.body!.tools).toEqual([
    { type: "web_search_20260318", name: "web_search", max_uses: 2, allowed_callers: ["direct"] },
  ]);
});

test("Claude goes on after a pause", async () => {
  const content = [{ type: "server_tool_use", id: "1" }];
  const asked = answers([200, { stop_reason: "pause_turn", content, container: { id: "c1" } }], [200, ANSWERS.claude]);
  expect(await read("claude")).toEqual({ type: "answered", text: "{ answer }" });
  expect(asked[1]!.body).toMatchObject({
    container: "c1",
    messages: [{ role: "user" }, { role: "assistant", content }],
  });
});

test("Claude isn't asked forever", async () => {
  const asked = answers([200, { stop_reason: "pause_turn", content: [] }]);
  expect(await read("claude")).toEqual({ type: "problem", problem: "failed" });
  expect(asked).toHaveLength(5);
});

test("Google reads without a search if it won't search with this key", async () => {
  const asked = answers([403, { error: { status: "PERMISSION_DENIED" } }], [200, ANSWERS.google]);
  expect(await read("google")).toEqual({ type: "answered", text: "{ answer }" });
  expect(asked.map(({ body }) => body && "tools" in body)).toEqual([true, false]);
});

const GOOGLE_WRONG = { error: { code: 400, status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } };
test.for<[AiId, number, unknown, AiProblem]>([
  ["claude", 401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, "badKey"],
  ["openai", 401, { error: { code: "invalid_api_key" } }, "badKey"],
  ["google", 400, GOOGLE_WRONG, "badKey"],
  ["claude", 400, { error: { message: "Your credit balance is too low" } }, "noCredit"],
  ["claude", 402, { error: { type: "billing_error" } }, "noCredit"],
  ["openai", 429, { error: { code: "credit_balance_exhausted", type: "insufficient_quota" } }, "noCredit"],
  ["openai", 429, { error: { code: "rate_limit_exceeded" } }, "busy"],
  ["claude", 529, { error: { type: "overloaded_error" } }, "busy"],
  ["google", 500, "", "failed"],
  ["claude", 200, "<html>", "failed"],
])("%s with %i: %j is %s", async ([ai, status, body, problem]) => {
  answers([status, body]);
  expect(await AIS[ai].check(KEY)).toBe(problem);
  expect(await read(ai)).toEqual({ type: "problem", problem });
});

test("without a network, nobody can be reached", async () => {
  vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Load failed")));
  for (const ai of AI_IDS) expect(await AIS[ai].check(KEY)).toBe("unreachable");
});

test("what surely isn't a key", () => {
  expect(canBeKey(KEY)).toBe(true);
  for (const text of ["", "short", `${KEY} ${KEY}`, "https://aistudio.google.com/apikey"])
    expect(canBeKey(text)).toBe(false);
});

const LISTS = {
  claude: [
    { id: "claude-opus-9", line: "opus" },
    { id: "claude-haiku-9", line: "haiku" },
    { id: "claude-haiku-8", line: "haiku" },
    { id: "claude-haiku-7", line: "haiku" },
  ],
  openai: [{ id: "gpt-9.3-astra" }, { id: "gpt-9-luna-audio" }, { id: "gpt-9.1-luna" }, { id: "gpt-9.2-sol" }],
};
test.for<[AiId, ModelId | undefined, readonly object[], string]>([
  ["claude", undefined, LISTS.claude, "claude-haiku-9"],
  ["claude", "opus", LISTS.claude, "claude-opus-9"],
  ["openai", undefined, LISTS.openai, "gpt-9.1-luna"],
  ["openai", "sol", LISTS.openai, "gpt-9.2-sol"],
])("%s with %s uses the newest of that kind", async ([ai, model, data, version]) => {
  const asked = answers([200, { data }], [200, ANSWERS[ai]]);
  expect(await readNewest(ai, model)).toEqual({ type: "answered", text: "{ answer }" });
  expect(asked.map(({ body }) => body?.model)).toEqual([undefined, version]);
});

test("Google knows its newest by name", async () => {
  const asked = answers([200, ANSWERS.google]);
  await readNewest("google");
  await readNewest("google", "pro");
  expect(asked.map(({ body }) => body?.model)).toEqual(["gemini-flash-latest", "gemini-pro-latest"]);
});

test("if the newest can't be used, the one before it is, and no more than that", async () => {
  const list = [200, { data: LISTS.claude }] as const;
  const asked = answers(list, [400, {}], [200, ANSWERS.claude]);
  expect(await readNewest("claude")).toEqual({ type: "answered", text: "{ answer }" });
  expect(asked.map(({ body }) => body?.model)).toEqual([undefined, "claude-haiku-9", "claude-haiku-8"]);
  const refused = answers(list, [400, {}]);
  expect(await readNewest("claude")).toEqual({ type: "problem", problem: "failed" });
  expect(refused).toHaveLength(3);
});

test("what's wrong with every version isn't tried again", async () => {
  const asked = answers([200, { data: LISTS.claude }], [402, {}]);
  expect(await readNewest("claude")).toEqual({ type: "problem", problem: "noCredit" });
  expect(asked).toHaveLength(2);
  answers([200, { data: [] }]);
  expect(await readNewest("claude")).toEqual({ type: "problem", problem: "noModel" });
});

test.for<[AiId, string]>([
  ["claude", "https://api.anthropic.com/"],
  ["openai", "https://api.openai.com/"],
  ["google", "https://generativelanguage.googleapis.com/"],
])("the key for %s only ever goes to %s", async ([ai, host]) => {
  const asked = answers([200, ANSWERS[ai]]);
  await AIS[ai].check(KEY);
  await read(ai);
  await readNewest(ai);
  expect(asked.length).toBeGreaterThanOrEqual(3);
  expect(asked.filter(({ url }) => !url.startsWith(host))).toEqual([]);
});
