import { SolidBaseRoot } from "@kobalte/solidbase/client";
import { createRouter } from "@solidjs/router";
import { fileRoutes } from "@solidjs/router/fs";
import { pageRoutes } from "virtual:file-routes";

/** Where the guide is served, such as /ritual on GitHub Pages. The router adds a slash of its own. */
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
// Every file in src/routes/ is a page.
const Router = createRouter({ routes: fileRoutes(pageRoutes), base });

export default function App() {
  return <Router>{(props) => <SolidBaseRoot>{props.children}</SolidBaseRoot>}</Router>;
}
