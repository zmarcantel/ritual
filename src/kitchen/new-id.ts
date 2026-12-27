/** For something that somebody adds. Two tablets can't make the same one. `randomUUID` would need a page that's served securely. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
