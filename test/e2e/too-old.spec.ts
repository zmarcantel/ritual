import { attach, expect, test } from "./fixtures.ts";
import { helpPlaywright } from "./old-browser-help.ts";

const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; M50 Mini) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/83.0 Safari/537.36";

/** Takes away what only newer browsers have. */
const TOO_OLD = (android: string) => {
  for (const name of ["CSSCounterStyleRule", "CSSContainerRule"])
    delete (window as unknown as Record<string, unknown>)[name];
  if (!navigator.vendor.includes("Apple")) Object.defineProperty(navigator, "userAgent", { value: android });
};

test("a browser that's too old says what to update, and nothing else happens", async ({ page, isOld }, info) => {
  await page.addInitScript(TOO_OLD, ANDROID);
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
  // Only Decaid's own window can be left.
  await expect(page.getByRole("button")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  // Ritual didn't start, so nothing talks to the machine.
  expect(asked.filter((path) => /^\/(api|ws)\//.test(path))).toEqual([]);
});

test("in Decaid's own window, it leads back to Decaid", async ({ page, isOld }, info) => {
  await page.addInitScript(TOO_OLD, ANDROID);
  await page.addInitScript(() => {
    // As Decaid does it: this leads to an address that its window catches.
    Object.assign(window, { __DECENT_HOST__: true, decentApp: { exitToDashboard: () => location.assign("/#left") } });
  });
  await page.goto("/");
  if (isOld) await helpPlaywright(page);
  await attach(page, info, "too old");
  await page.getByRole("button", { name: "Back to Decaid" }).tap();
  await expect(page).toHaveURL(/#left$/);
});
