import { createSignal, Show } from "solid-js";
import { ChoiceButton } from "../components/ChoiceButton.tsx";
import { Pill } from "../components/Pill.tsx";
import type { OwnProfile } from "../kitchen/drinks.ts";
import { useStation } from "../station/context.ts";
import { FormCaption } from "./Form.tsx";
import styles from "./ProfileField.module.css";
import { ProfileSheet } from "./ProfileSheet.tsx";

interface Props {
  /** Its own. */
  readonly value: OwnProfile | undefined;
  /** Whose it is without one: "Same as the drink", and "Use drink's profile" to go back to that. */
  readonly otherwise?:
    { readonly same: string; readonly use: string; readonly profile: OwnProfile | undefined } | undefined;
  /** `undefined` follows the other one again. */
  readonly onChange: (value: OwnProfile | undefined) => void;
}

const titleOf = (value: OwnProfile | undefined) => value?.profile.title ?? undefined;

/** A profile of its own, or somebody else's. */
export function ProfileField(props: Props) {
  const station = useStation();
  const [isChoosing, setIsChoosing] = createSignal(false);
  const follows = () => (props.value ? undefined : props.otherwise);
  return (
    <>
      <div class={styles.field}>
        <FormCaption>Profile</FormCaption>
        <div class={styles.choice}>
          <ChoiceButton
            isField
            label="Profile"
            name={follows()?.same ?? titleOf(props.value) ?? "Choose a profile"}
            detail={titleOf(follows()?.profile)}
            icon="brew"
            onPress={() => setIsChoosing(true)}
          />
          <Show when={props.value && props.otherwise}>
            {(otherwise) => <Pill onPress={() => props.onChange(undefined)}>{otherwise().use}</Pill>}
          </Show>
        </div>
      </div>
      <Show when={isChoosing()}>
        <ProfileSheet
          onClose={() => setIsChoosing(false)}
          pick={{
            chosen: titleOf(props.value ?? props.otherwise?.profile),
            onPick({ id, temperature }) {
              const profile = station.profiles.whole(id);
              if (profile) props.onChange({ profile, temperature });
              setIsChoosing(false);
            },
          }}
        />
      </Show>
    </>
  );
}
