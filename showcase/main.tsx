import "../src/theme/tokens.css";
import "../src/theme/base.css";
import "./showcase.css";
import { render } from "@solidjs/web";
import { createTheme } from "../src/theme/theme.ts";
import { Showcase } from "./Showcase.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

render(() => <Showcase theme={createTheme()} />, root);
