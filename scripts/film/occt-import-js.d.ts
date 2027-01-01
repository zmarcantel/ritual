// It comes without types. These are only what's used here.
declare module "occt-import-js" {
  interface Node {
    readonly name: string;
    readonly meshes: readonly number[];
    readonly children: readonly Node[];
  }
  interface Mesh {
    readonly color?: readonly [number, number, number];
    readonly attributes: {
      readonly position: { readonly array: readonly number[] };
      readonly normal?: { readonly array: readonly number[] };
    };
    readonly index: { readonly array: readonly number[] };
  }
  interface Options {
    readonly linearUnit: "centimeter";
    readonly linearDeflectionType: "absolute_value";
    readonly linearDeflection: number;
    readonly angularDeflection: number;
  }
  interface OpenCascade {
    ReadStepFile: (
      model: Uint8Array,
      options: Options,
    ) => { readonly success: boolean; readonly root: Node; readonly meshes: readonly Mesh[] };
  }
  export default function openCascade(): Promise<OpenCascade>;
}
