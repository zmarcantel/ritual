import { render, screen } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, test, vi } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createKitchen, KitchenContext } from "../kitchen/kitchen.ts";
import { PhotographBag } from "./PhotographBag.tsx";

afterEach(() => vi.unstubAllGlobals());

/** `hasOnlyPlayer` is a web view where a video covers the page, such as Decaid's on an iPad. */
function show(hasOnlyPlayer: boolean) {
  const getUserMedia = vi.fn<MediaDevices["getUserMedia"]>(async () => {
    throw new DOMException("No camera", "NotFoundError");
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: hasOnlyPlayer && query === "(-webkit-video-playable-inline: 0)",
  }));
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  const station = createFakeStation({ store: { all: {} } });
  render(() => {
    const kitchen = createKitchen(station);
    return (
      <KitchenContext value={kitchen}>
        <PhotographBag
          title="Scan bag"
          ai="claude"
          read={() => Promise.resolve(undefined)}
          onChangeAi={() => {}}
          onClose={() => {}}
        />
      </KitchenContext>
    );
  });
  flush();
  return getUserMedia;
}

test("a live picture is from the camera on the side of the display", async () => {
  const getUserMedia = show(false);
  expect(screen.getByText("Opening the camera…")).toBeVisible();
  expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
    video: expect.objectContaining({ facingMode: "user" }),
    audio: false,
  });
  // Without a camera, a photo that's there already is fine too.
  expect(await screen.findByText(/or choose one that you have/)).toBeVisible();
  expect(screen.getByLabelText("A photo of the bag")).not.toHaveAttribute("capture");
});

test("where a video would cover the page, and nothing can draw the picture, the tablet's own camera takes the photo", () => {
  const getUserMedia = show(true);
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(screen.getByLabelText("A photo of the bag")).toHaveAttribute("capture", "user");
  expect(screen.getByRole("button", { name: "Take a photo" })).toBeEnabled();
});
