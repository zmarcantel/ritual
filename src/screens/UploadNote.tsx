import { Show } from "solid-js";
import { Icon, type IconName } from "../components/Icon.tsx";
import type { ShotId } from "../station/history.ts";
import { useStation } from "../station/context.ts";
import type { UploadState } from "../station/visualizer.ts";
import styles from "./UploadNote.module.css";

const NOTES: Readonly<Record<UploadState, { readonly icon: IconName; readonly text: string }>> = {
  uploading: { icon: "loading", text: "Uploading to Visualizer" },
  uploaded: { icon: "check", text: "Uploaded to Visualizer" },
  failed: { icon: "close", text: "Not uploaded to Visualizer" },
};

/** Whether this shot is on Visualizer. There's nothing to see for somebody who doesn't use that. */
export function UploadNote(props: { readonly shot: ShotId | undefined }) {
  const station = useStation();
  const state = () => {
    const { latest } = station.visualizer;
    return latest && latest.id === props.shot ? latest.state : undefined;
  };
  return (
    <Show when={state()}>
      {(now) => (
        <p class={styles.note} role="status" data-state={now()}>
          <span class={styles.icon}>
            <Icon name={NOTES[now()].icon} size={20} />
          </span>
          {NOTES[now()].text}
        </p>
      )}
    </Show>
  );
}
