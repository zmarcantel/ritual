import type { ProfileId } from "../station/profiles.ts";

/** Where this tablet remembers them. */
const KEY = "ritual.profiles";
const HOW_MANY = 3;

/** The last ones that were chosen in Ritual, the latest first. */
export function recentProfiles(): readonly ProfileId[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id): id is ProfileId => typeof id === "string") : [];
  } catch {
    // The browser may refuse, or it's something that we didn't write.
    return [];
  }
}

export function rememberProfile(id: ProfileId): void {
  const all = [id, ...recentProfiles().filter((other) => other !== id)].slice(0, HOW_MANY);
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // It's only for convenience.
  }
}
