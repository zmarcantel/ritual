import type { Browser, BrowserContext } from "@playwright/test";
import { startNetwork } from "../../test/e2e/network.ts";
import { play } from "../../test/mock/scenarios.ts";
import { MockDecaid } from "../../test/mock/server/server.ts";
import { API, Drive, TABLET } from "./drive.ts";
import type { Screen } from "./screens.ts";

const SKIN = `${TABLET}:24800`;
/** As in `src/screens/welcomed.ts`. */
const WELCOMED_KEY = "ritual.welcomed";
/** The mock's clock begins then. */
export const NOW = Date.UTC(2026, 0, 1, 8);

/** An iPad mini held sideways. */
export const SIZE = { width: 1133, height: 744 };

/** A phone held upright, without what its browser has around the page. */
export const PHONE = { width: 390, height: 760 };

interface Options extends Pick<Screen, "machine" | "begin" | "isNew"> {
  /** Pixels for each of the page's own. */
  readonly sharpness: number;
  /** Pictures are of what's there once everything has arrived. A film shows it moving. */
  readonly moves?: boolean;
}

/** A tablet with the built skin, which `skin` serves, and a Decaid of its own. Its clock stands still until it's told to go on. */
export async function openTablet(browser: Browser, skin: string, options: Options) {
  const mock = await MockDecaid.start({ skinOrigin: `http://${SKIN}` });
  const network = await startNetwork(
    new Map([
      [SKIN, skin],
      [API, mock.host],
    ]),
  );
  const contexts: BrowserContext[] = [];
  const open = async (viewport: { width: number; height: number }, sharpness: number) => {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: sharpness,
      isMobile: true,
      hasTouch: true,
      reducedMotion: options.moves ? "no-preference" : "reduce",
      timezoneId: "UTC",
      locale: "en-US",
      proxy: { server: network.url },
    });
    context.setDefaultTimeout(10_000);
    contexts.push(context);
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.install({ time: NOW });
    await page.clock.pauseAt(NOW + 1_000);
    return page;
  };
  const errors: string[] = [];
  const close = async () => {
    for (const context of contexts) await context.close();
    await network.close();
    await mock.close();
  };
  try {
    const page = await open(SIZE, options.sharpness);
    const decaid = play(mock, "normalShot", options.machine);
    Object.assign(decaid.settings.service.state, { gatewayMode: "tracking", blockOnNoScale: true });
    options.begin?.(decaid);
    if (!options.isNew) await page.addInitScript(`localStorage.setItem("${WELCOMED_KEY}", "yes")`);
    await page.goto(`http://${SKIN}/`);
    return {
      drive: new Drive(page, mock, decaid),
      close,
      /** On the same Wi-Fi. */
      openPhone: () => open(PHONE, 2),
      /** Nothing went wrong in the page that only its console would tell. */
      check(): void {
        if (errors.length > 0) throw new Error(errors.join("\n"));
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
