import "../theme/tokens.css";
import "../theme/base.css";
// Before the components, so that their own styles win.
import { render } from "@solidjs/web";
import { decaidAddress } from "../decaid/address.ts";
import { createTransport } from "../decaid/transport.ts";
import { tellTablet, visitIn, type FromPhone, type Told } from "../station/phone.ts";
import { PhonePage } from "./PhonePage.tsx";

const transport = createTransport(decaidAddress(location, import.meta.env.DEV));
// After the #, so that it isn't in the request for the page.
const visit = visitIn(location.hash.slice(1));

const tell = async (what: FromPhone): Promise<Told> => (visit ? tellTablet(transport, visit, what) : "gone");

render(() => <PhonePage tell={tell} />, document.getElementById("root")!);
