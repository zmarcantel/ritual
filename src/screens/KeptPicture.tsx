import { createEffect, createSignal, Show } from "solid-js";
import type { PhotoId, Photos, PhotoSize } from "../station/photos.ts";

/** One of the pictures that Decaid keeps. Empty until it has sent it. */
export function KeptPicture(props: { readonly of: Photos; readonly id: PhotoId; readonly size: PhotoSize }) {
  const [source, setSource] = createSignal<string>();
  createEffect(
    () => ({ photos: props.of, id: props.id, size: props.size }),
    ({ photos, id, size }) => {
      let isOld = false;
      void photos.read(id, size).then((picture) => {
        if (!isOld) setSource(picture);
      });
      return () => {
        isOld = true;
      };
    },
  );
  return <Show when={source()}>{(address) => <img src={address()} alt="" />}</Show>;
}
