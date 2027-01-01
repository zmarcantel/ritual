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
      title: "Ritual",
      description: "How to make coffee with Ritual, how it's built, and why it looks like it does.",
      lang: "en",
      lastUpdated: false,
      themeConfig: {
        // A new page in src/routes/ has to be added here to show in the sidebar. It's in reading order: the links to the
        // previous and next page follow it.
        sidebar: {
          "/": [
            {
              title: "Using Ritual",
              items: [
                { title: "Making coffee with Ritual", link: "/" },
                { title: "Your first espresso", link: "/using/first-drink" },
                { title: "Milk drinks", link: "/using/milk" },
                { title: "Every day", link: "/using/everyday" },
                { title: "Scan your coffee", link: "/using/scan" },
                { title: "When something's wrong", link: "/using/problems" },
              ],
            },
            {
              title: "Working on Ritual",
              items: [
                { title: "Getting started", link: "/develop" },
                { title: "How the project is laid out", link: "/layout" },
              ],
            },
            {
              title: "Understanding Decaid",
              items: [
                { title: "Devices and sensors", link: "/devices" },
                { title: "Decaid's API", link: "/decaid" },
              ],
            },
            {
              title: "How Ritual works",
              items: [
                { title: "How Solid works", link: "/solid" },
                { title: "The Station", link: "/station" },
                { title: "Making a drink", link: "/drink" },
                { title: "The kitchen", link: "/kitchen" },
                { title: "Patterns", link: "/patterns" },
                { title: "Pictures from elsewhere", link: "/pictures" },
              ],
            },
            {
              title: "Testing",
              items: [
                { title: "Testing", link: "/testing" },
                { title: "The mock Decaid", link: "/mock" },
              ],
            },
            {
              title: "Making a change",
              items: [
                { title: "Building the interface", link: "/interface" },
                { title: "Writing CSS", link: "/styles" },
                { title: "Before you commit", link: "/checks" },
                { title: "Keeping this guide current", link: "/this-guide" },
              ],
            },
            {
              title: "Design: the basics",
              items: [
                { title: "The design guide", link: "/design" },
                { title: "Screens and sizes", link: "/screens" },
                { title: "Rules that apply everywhere", link: "/design/rules" },
                { title: "Foundations", link: "/design/foundations" },
                { title: "Words and numbers", link: "/design/words" },
                { title: "Components", link: "/design/components" },
                { title: "The page around it", link: "/design/shell" },
                { title: "Asleep, and the settings", link: "/design/sleep" },
              ],
            },
            {
              title: "Design: making a drink",
              items: [
                { title: "The first time", link: "/design/first-time" },
                { title: "Drinks", link: "/design/drinks" },
                { title: "Setup", link: "/design/setup" },
                { title: "Choosing a profile", link: "/design/profiles" },
                { title: "Brew", link: "/design/brew" },
                { title: "Milk and water", link: "/design/milk" },
                { title: "Calibrating a milk", link: "/design/calibration" },
                { title: "The summary", link: "/design/summary" },
                { title: "What's saved, and when", link: "/design/saving" },
                { title: "Sharing with other apps", link: "/design/sharing" },
                { title: "The guide for guests", link: "/design/guided" },
              ],
            },
            {
              title: "Design: the other tabs",
              items: [
                { title: "Brew and Steam", link: "/design/machine-tabs" },
                { title: "Hot Water", link: "/design/hot-water" },
                { title: "Clean", link: "/design/clean" },
                { title: "Coffee", link: "/design/coffee" },
              ],
            },
            {
              title: "Design: the thinking",
              items: [
                { title: "How it behaves", link: "/design/behavior" },
                { title: "Water in the tank", link: "/design/water" },
                { title: "Decisions", link: "/design/decisions" },
                { title: "Open questions", link: "/design/open" },
              ],
            },
          ],
        },
      },
    }),
    solid(solidBase.startConfig()),
  ],
});
