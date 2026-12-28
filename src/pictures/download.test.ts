import { afterEach, expect, test, vi } from "vitest";
import { download } from "./download.ts";

afterEach(() => vi.unstubAllGlobals());

/** What the site answers, and whether a browser can show what's there. */
function site(answer: Response | undefined, isShown = false) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    if (!answer) throw new TypeError("Failed to fetch");
    return answer;
  });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal(
    "Image",
    class extends EventTarget {
      set src(address: string) {
        if (address) queueMicrotask(() => this.dispatchEvent(new Event(isShown ? "load" : "error")));
      }
    },
  );
  return fetch;
}
const typed = (type: string, status = 200) => new Response("…", { status, headers: { "Content-Type": type } });

test("a picture is always a new one, and the site doesn't hear who asks", async () => {
  const fetch = site(typed("image/jpeg"));
  expect(await download("https://a.example/")).toMatchObject({ type: "picture" });
  expect(fetch.mock.calls[0]?.[1]).toMatchObject({
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
});

test("what's wrong with a link is told apart", async () => {
  site(typed("text/html"));
  expect(await download("https://a.example/")).toEqual({ type: "notAPicture" });
  site(typed("text/html", 404));
  expect(await download("https://a.example/")).toEqual({ type: "refused", status: 404 });
  site(undefined);
  expect(await download("https://a.example/")).toEqual({ type: "unreachable" });
  site(undefined, true);
  expect(await download("https://a.example/")).toEqual({ type: "notShared" });
});
