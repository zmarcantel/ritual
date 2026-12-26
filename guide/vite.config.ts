import { createSolidBase } from "@kobalte/solidbase/config";
import defaultTheme from "@kobalte/solidbase/default-theme";
import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

const solidBase = createSolidBase(defaultTheme);

export default defineConfig({
  server: {
    // Not the skin's 5173, so both can run at once.
    port: 5174,
    strictPort: true,
    // `tailscale serve` shares the guide with your other devices. It forwards to 127.0.0.1, where Vite doesn't listen
    // by default, and keeps the .ts.net hostname, which Vite would refuse.
    host: "127.0.0.1",
    allowedHosts: [".ts.net"],
  },
  plugins: [
    solidBase.plugin({
      title: "Ritual developer guide",
      description: "How Ritual is built, and how to work on it.",
      lang: "en",
      lastUpdated: false,
      themeConfig: {
        // A new page in src/routes/ has to be added here to show in the sidebar.
        sidebar: {
          "/": [
            {
              title: "Start here",
              items: [
                { title: "Getting started", link: "/" },
                { title: "How the project is laid out", link: "/layout" },
              ],
            },
            {
              title: "Understanding Decaid",
              items: [{ title: "Devices and sensors", link: "/devices" }],
            },
            {
              title: "The design",
              items: [
                { title: "The design guide", link: "/design" },
                { title: "Foundations", link: "/design/foundations" },
                { title: "Words and numbers", link: "/design/words" },
                { title: "Components", link: "/design/components" },
                { title: "The page around it", link: "/design/shell" },
                { title: "Setup", link: "/design/setup" },
                { title: "Brew", link: "/design/brew" },
                { title: "Milk and water", link: "/design/milk" },
                { title: "Calibrating a milk", link: "/design/calibration" },
                { title: "The summary", link: "/design/summary" },
                { title: "The Brew and Steam tabs", link: "/design/machine-tabs" },
                { title: "Hot water", link: "/design/hot-water" },
                { title: "Clean", link: "/design/clean" },
                { title: "Coffee", link: "/design/coffee" },
                { title: "The guide for guests", link: "/design/guided" },
                { title: "How it behaves", link: "/design/behaviour" },
                { title: "Decisions", link: "/design/decisions" },
                { title: "Open questions", link: "/design/open" },
              ],
            },
            {
              title: "Working on Ritual",
              items: [
                { title: "How Solid works", link: "/solid" },
                { title: "Decaid's API", link: "/decaid" },
                { title: "The Station", link: "/station" },
                { title: "Screens and sizes", link: "/screens" },
                { title: "Testing", link: "/testing" },
                { title: "The mock Decaid", link: "/mock" },
                { title: "Before you commit", link: "/checks" },
                { title: "Keeping this guide current", link: "/this-guide" },
              ],
            },
          ],
        },
      },
    }),
    solid(solidBase.startConfig()),
  ],
});
