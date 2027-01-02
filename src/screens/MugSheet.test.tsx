import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, test } from "vitest";
import { createFakeStation } from "../../test/fake-station.ts";
import { createKitchen, KitchenContext } from "../kitchen/kitchen.ts";
import { milliliters } from "../kitchen/units.ts";
import { StationContext } from "../station/context.ts";
import { MugForm } from "./MugSheet.tsx";

test("it says so when the scale couldn't be zeroed", async () => {
  const station = createFakeStation({ scale: { readings: { weight: 200 } } });
  station.commands.tare.mockResolvedValue({ type: "unreachable" });
  render(() => (
    <StationContext value={station}>
      <KitchenContext value={createKitchen(station)}>
        <MugForm mug={undefined} pours={milliliters(350)} shape="travel" onClose={() => {}} onSaved={() => {}} />
      </KitchenContext>
    </StationContext>
  ));
  fireEvent.click(screen.getByRole("button", { name: "Zero" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No answer from Decaid");
});
