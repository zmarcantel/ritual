import { join } from "node:path";

/** The tablet, as far as the browser knows. This address is reserved for examples, so nothing real can have it. */
const TABLET = "192.0.2.1";

// The ports are those of a real Decaid: a skin is on one of its own, and the API is always on 8080.
export const SKIN_HOST = `${TABLET}:24800`;
export const API_HOST = `${TABLET}:8080`;
export const SKIN_ORIGIN = `http://${SKIN_HOST}`;

/** Where the skin that these tests build is served. */
export const BUILT_SKIN = "http://localhost:4173";
/** The page with every component. */
export const BUILT_SHOWCASE = "http://localhost:4174";
/** Where the skin really is. `SKIN_URL` is for one that's already being served, such as by a Decaid that it's installed in. */
export const SKIN_URL = process.env.SKIN_URL ?? BUILT_SKIN;

/** Where the old browser is kept that some of these tests run in. */
export const OLD_BROWSER_DIRECTORY = join(import.meta.dirname, "../../.old-browser");
