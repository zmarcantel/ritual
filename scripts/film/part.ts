/** One part of the machine, in cm: x to the right, y up, and z to the front. */
export interface Part {
  /** Where it is in Decent's model. */
  readonly number: number;
  readonly name: string;
  /** In the model. Most of it has no color there. */
  readonly isLight: boolean;
  readonly corners: readonly number[];
  readonly normals: readonly number[];
  readonly triangles: readonly number[];
}
