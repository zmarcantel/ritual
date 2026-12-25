/** Where Decaid's API is: the start of the address of a request, and of a channel. */
export interface Address {
  readonly http: string;
  readonly ws: string;
}

const API_PORT = 8080;

/**
 * Works it out from the page's own address.
 *
 * Decaid serves each skin from a port of its own, 24800 or above, and its API always from 8080. In development the page
 * comes from the dev server, which passes requests on to Decaid, and Decaid would refuse them if they came directly.
 */
export function decaidAddress(page: Pick<Location, "protocol" | "host" | "hostname">, isDev: boolean): Address {
  const host = isDev ? page.host : `${page.hostname}:${API_PORT}`;
  const isSecure = page.protocol === "https:";
  return { http: `${isSecure ? "https" : "http"}://${host}`, ws: `${isSecure ? "wss" : "ws"}://${host}` };
}
