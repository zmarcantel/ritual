import type { IconName } from "../components/Icon.tsx";
import type { Tone } from "../theme/tone.ts";

export type TabName = "drinks" | "brew" | "steam" | "hotWater" | "clean" | "coffee";

export interface Tab {
  readonly value: TabName;
  readonly name: string;
  readonly icon: IconName;
  readonly tone: Tone;
}

/** From top to bottom, at each side, for either hand. */
export const TABS: { readonly left: readonly Tab[]; readonly right: readonly Tab[] } = {
  left: [
    { value: "drinks", name: "Drinks", icon: "home", tone: "home" },
    { value: "brew", name: "Brew", icon: "brew", tone: "brew" },
    { value: "steam", name: "Steam", icon: "steam", tone: "steam" },
  ],
  right: [
    { value: "hotWater", name: "Hot Water", icon: "water", tone: "water" },
    { value: "clean", name: "Clean", icon: "clean", tone: "clean" },
    { value: "coffee", name: "Coffee", icon: "coffee", tone: "coffee" },
  ],
};
