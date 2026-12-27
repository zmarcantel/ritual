// Runs once, before the end-to-end tests.

import { installOldBrowser, oldBrowser } from "../../scripts/old-browser.ts";
import { OLD_BROWSER_DIRECTORY } from "./addresses.ts";

export default async function install(): Promise<void> {
  const browser = oldBrowser();
  if (browser) await installOldBrowser(browser, OLD_BROWSER_DIRECTORY);
}
