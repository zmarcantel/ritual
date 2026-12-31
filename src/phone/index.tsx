import "../theme/tokens.css";
import "../theme/base.css";
// Before the components, so that their own styles win.
import { render } from "@solidjs/web";
import { wantedIn } from "../bag/wanted.ts";
import { decaidAddress } from "../decaid/address.ts";
import { createTransport } from "../decaid/transport.ts";
import { tellTablet, type FromPhone, type Told } from "../station/phone.ts";
import { PhonePage } from "./PhonePage.tsx";

const transport = createTransport(decaidAddress(location, import.meta.env.DEV));
// After the #, so that it isn't in the request for the page.
const wanted = wantedIn(location.hash);

const tell = async (what: FromPhone): Promise<Told> => (wanted ? tellTablet(transport, wanted.visit, what) : "gone");

render(() => <PhonePage wanted={wanted} tell={tell} />, document.getElementById("root")!);
