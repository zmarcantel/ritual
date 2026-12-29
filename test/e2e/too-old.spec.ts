import { attach, expect, test } from "./fixtures.ts";
import { helpPlaywright } from "./old-browser-help.ts";

const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; M50 Mini) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/83.0 Safari/537.36";

test("a browser that's too old says what to update, and nothing else happens", async ({ page, isOld }, info) => {
  await page.addInitScript((android) => {
    // What only newer browsers have.
    for (const name of ["CSSCounterStyleRule", "CSSContainerRule"])
      delete (window as unknown as Record<string, unknown>)[name];
    if (!navigator.vendor.includes("Apple")) Object.defineProperty(navigator, "userAgent", { value: android });
  }, ANDROID);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto("/");
  if (isOld) await helpPlaywright(page);
  const message = page.getByRole("alert");
  await expect(message).toContainText("Ritual needs a newer browser");
  await expect(message).toContainText(
    info.project.name === "ipad-mini"
      ? "Please update iPadOS"
      : "Please update Android System WebView in the Play Store",
  );
  await attach(page, info, "too old");
  await page.waitForLoadState("networkidle");
  // Ritual didn't start, so nothing talks to the machine.
  expect(asked.filter((path) => /^\/(api|ws)\//.test(path))).toEqual([]);
});
