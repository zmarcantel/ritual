import "./theme/tokens.css";
import "./theme/base.css";
// Before the components, so that their own styles win.
import { render } from "@solidjs/web";
import { App } from "./App.tsx";
import { decaidAddress } from "./decaid/address.ts";
import { createTransport } from "./decaid/transport.ts";
import { StationContext } from "./station/context.ts";
import { createStation } from "./station/station.ts";
import "./plain.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

// Made once, before any screen, and never closed: they last as long as the page.
const station = createStation(createTransport(decaidAddress(location, import.meta.env.DEV)));

render(
  () => (
    <StationContext value={station}>
      <App />
    </StationContext>
  ),
  root,
);
