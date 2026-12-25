/** Whether Decaid sent one of the values that we know. A newer Decaid may have more than its types say. */
export function isOneOf<Value extends string>(known: Readonly<Record<Value, unknown>>, value: unknown): value is Value {
  return typeof value === "string" && Object.keys(known).includes(value);
}
