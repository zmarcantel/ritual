import { For } from "solid-js";
import { Icon } from "../components/Icon.tsx";
import { toned } from "../theme/tone.ts";
import styles from "./SideTabs.module.css";
import type { Tab, TabName } from "./tabs.ts";

interface Props {
  readonly side: "left" | "right";
  readonly tabs: readonly Tab[];
  /** `undefined` while something else has the page, such as the settings. */
  readonly open: TabName | undefined;
  readonly onOpen: (tab: TabName) => void;
  /** While the machine runs, there's no going anywhere else. */
  readonly isLocked: boolean;
}

/** Tabs at one side of the page, like those of a folder. The open one is part of the page. */
export function SideTabs(props: Props) {
  return (
    <nav class={styles.tabs} data-side={props.side} aria-label={props.side === "left" ? "Making" : "More"}>
      <For each={props.tabs}>
        {(tab) => {
          const isOpen = () => tab.value === props.open;
          return (
            <button
              type="button"
              style={toned(tab.tone)}
              aria-current={isOpen() ? "page" : undefined}
              disabled={props.isLocked && !isOpen()}
              onClick={() => props.onOpen(tab.value)}
            >
              <Icon name={tab.icon} size={isOpen() ? 34 : 26} />
              <span>{tab.name}</span>
            </button>
          );
        }}
      </For>
    </nav>
  );
}
