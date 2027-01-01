/** How far the film is, along the bottom, because whoever watches it has no controls that say so. It has a piece for each chapter. */
export class Bar {
  readonly #pieces: readonly { readonly start: number; readonly end: number; readonly done: HTMLElement }[];

  /** When each chapter starts, and when the film ends, in seconds. */
  constructor(to: HTMLElement, starts: readonly number[], length: number) {
    const bar = document.createElement("div");
    bar.id = "bar";
    this.#pieces = starts.map((start, index) => {
      const end = starts[index + 1] ?? length;
      const piece = document.createElement("span");
      piece.style.flexGrow = `${end - start}`;
      const done = document.createElement("i");
      piece.append(done);
      bar.append(piece);
      return { start, end, done };
    });
    to.append(bar);
  }

  show(time: number): void {
    for (const { start, end, done } of this.#pieces) {
      const part = Math.min(1, Math.max(0, (time - start) / (end - start)));
      done.style.width = `${part * 100}%`;
    }
  }
}
