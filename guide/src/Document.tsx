import { getHtmlProps } from "@kobalte/solidbase/server";
import { HydrationScript } from "@solidjs/web";
import type { ParentProps } from "solid-js";

// The HTML around every page. The guide is rendered to HTML when it's built, so it has no index.html.
export default function Document(props: ParentProps) {
  return (
    <html {...getHtmlProps()}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <HydrationScript />
      </head>
      <body style={{ margin: 0 }}>
        <div id="app">{props.children}</div>
      </body>
    </html>
  );
}
