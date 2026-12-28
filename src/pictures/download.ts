/** A slow network is no reason to give up, but one that says nothing is. */
const PATIENCE_MS = 60_000;

export type Download =
  | { readonly type: "picture"; readonly blob: Blob }
  /** It's there, but its site lets no other page read it. */
  | { readonly type: "notShared" }
  /** Such as a page with an album. */
  | { readonly type: "notAPicture" }
  /** The site answered, but with this instead, such as 404. */
  | { readonly type: "refused"; readonly status: number }
  | { readonly type: "unreachable" };

/** A picture from somewhere else than Decaid. Always a new one, because a link can give another each time. */
export async function download(address: string): Promise<Download> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PATIENCE_MS);
  try {
    // Nobody has to know where it's asked from.
    const response = await fetch(address, {
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (!response.ok) return { type: "refused", status: response.status };
    const blob = await response.blob();
    return blob.type.startsWith("image/") ? { type: "picture", blob } : { type: "notAPicture" };
  } catch {
    // The browser doesn't tell a page why. But it shows pictures that it doesn't let the page read.
    return { type: (await canBeShown(address)) ? "notShared" : "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

function canBeShown(address: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    const end = (can: boolean) => {
      clearTimeout(timer);
      image.src = "";
      resolve(can);
    };
    const timer = setTimeout(() => end(false), PATIENCE_MS);
    image.addEventListener("load", () => end(true), { once: true });
    image.addEventListener("error", () => end(false), { once: true });
    image.referrerPolicy = "no-referrer";
    image.src = address;
  });
}
