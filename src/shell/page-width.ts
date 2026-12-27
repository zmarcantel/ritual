import { createContext, useContext } from "solid-js";

/** The tabs at both sides with their gaps, and the page's own edges. */
const AROUND = 2 * (12 + 82 + 12 + 30);

/** How wide what's on a page can be, before it's all scaled. A chart has to know, and everything else can stretch. */
export const contentWidth = (shellWidth: number): number => Math.floor(shellWidth - AROUND);

export const PageWidthContext = createContext<() => number>();
export const usePageWidth = (): (() => number) => useContext(PageWidthContext);
