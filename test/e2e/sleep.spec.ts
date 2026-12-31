// Asleep and awake again: the screensaver, wake-up times, and somebody's own photos.

import type { Page, Route } from "@playwright/test";
import { millimeters } from "../mock/server/units.ts";
import { attach, cutOff, expect, test } from "./fixtures.ts";

const saver = (page: Page) => page.getByRole("main", { name: "Asleep" });

/** As large as from a camera, and so noisy that it can't be made small easily. */
const photo = async (page: Page, name: string, color: string) => {
  const address = await page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 4032;
    canvas.height = 3024;
    const context = canvas.getContext("2d")!;
    const sky = context.createLinearGradient(0, 0, 0, 3024);
    sky.addColorStop(0, fill);
    sky.addColorStop(1, "#fff");
    context.fillStyle = sky;
    context.fillRect(0, 0, 4032, 3024);
    for (let index = 0; index < 60_000; index++) {
      context.fillStyle = `hsl(${(index * 47) % 360} 40% 50% / 25%)`;
      context.fillRect((index * 7919) % 4032, (index * 104_729) % 3024, 14, 14);
    }
    return canvas.toDataURL("image/jpeg", 0.95);
  }, color);
  return { name, mimeType: "image/jpeg", buffer: Buffer.from(address.split(",")[1]!, "base64") };
};

test("the machine sleeps and wakes, with a double tap or a choice", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Put the machine to sleep");
  await tablet.reach(() => saver(page).isVisible());
  await attach(page, info, "1 asleep");
  // One tap could be somebody who's wiping the screen.
  await saver(page).tap({ position: { x: 300, y: 100 } });
  await expect(page.getByRole("button", { name: "Wake the machine" })).toBeVisible();
  // The one that matters most has the color, and not the look of the other.
  await expect(page.getByRole("button", { name: "Wake the machine" })).toHaveCSS(
    "background-color",
    "rgb(234, 210, 172)",
  );
  await attach(page, info, "2 tapped");
  expect(decaid.machine.service.status.state).toBe("sleeping");
  await page.clock.runFor(1_000);
  await tablet.press("Just open Ritual");
  await expect(saver(page)).toHaveCount(0);
  await tablet.reachStatus("Asleep");
  await page.locator("header button[aria-expanded]").tap();
  await expect(page.getByText("The machine is sleeping.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reconnect" })).toBeDisabled();
  await attach(page, info, "2a the scale, meanwhile");
  await page.keyboard.press("Escape");
  await tablet.pass(61);
  await expect(saver(page)).toBeVisible();

  const woken = page.waitForResponse(/machine\/state\/idle$/);
  await saver(page).tap({ position: { x: 300, y: 100 } });
  await saver(page).tap({ position: { x: 300, y: 100 } });
  await woken;
  await tablet.reach(async () => (await saver(page).count()) === 0);
  await expect(page.getByRole("button", { name: "Drinks", exact: true })).toHaveAttribute("aria-current", "page");
});

test("a wake-up time wakes the machine, and Ritual with it", async ({ page, tablet, mock }, info) => {
  const decaid = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Sleep and Wake");
  await attach(page, info, "3 nothing set");
  await tablet.press("Add a wake-up time");
  await attach(page, info, "4 a new one");
  await tablet.press("Save");
  await expect(page.getByText("Monday to Friday")).toBeVisible();
  expect(await cutOff(page)).toEqual([]);
  await attach(page, info, "5 set");
  // The mock has a time of its own. This is what its clock says in two minutes.
  const soon = new Date(new Date(mock.clock.timestamp).getTime() + 120_000);
  const [schedule] = decaid.presence.service.state.schedules;
  schedule!.time = [soon.getHours(), soon.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
  schedule!.daysOfWeek = [];
  await tablet.press("Done");
  await tablet.press("Put the machine to sleep");
  await tablet.reach(() => saver(page).isVisible());
  await tablet.reach(async () => (await saver(page).count()) === 0);
  await expect(page.getByRole("button", { name: "Drinks", exact: true })).toHaveAttribute("aria-current", "page");
});

test("somebody's own photos, which are still there after a restart", async ({ page, tablet }, info) => {
  test.slow();
  const decaid = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Screensaver");
  const files = [await photo(page, "a.jpg", "#c9728a"), await photo(page, "b.jpg", "#7fb0d8")];
  await page
    .getByLabel("Photos to add")
    .setInputFiles([...files, { name: "not a photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no") }]);
  await expect(page.getByText("1 photo couldn't be added.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Photo \d/ })).toHaveCount(2);
  await expect(page.locator("button[aria-label^='Photo'] img")).toHaveCount(2);
  await attach(page, info, "6 photos");
  // The same picture by another name, and another one by the same name.
  const third = await photo(page, "a.jpg", "#8fd87f");
  await page.getByLabel("Photos to add").setInputFiles([{ ...files[0]!, name: "c.jpg" }, third]);
  await expect(page.getByText("1 photo was already here.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Photo \d/ })).toHaveCount(3);
  // Decaid takes no more at a time.
  const kept = Object.values(decaid.store.service.state.kept["ritual-photos"]!);
  expect(Math.max(...kept.map((value) => JSON.stringify(value).length))).toBeLessThan(1024 * 1024);
  await tablet.press("Corners");
  await tablet.reachMock(() => "screensaver" in (decaid.store.service.state.kept.ritual ?? {}));

  await tablet.reload();
  await tablet.reachStatus("Ready");
  await tablet.press("Put the machine to sleep");
  const screen = decaid.display.service.state;
  await tablet.reach(() => saver(page).locator("img").isVisible());
  await tablet.reachMock(() => screen.brightness === 40);
  await attach(page, info, "7 with a small clock");
  await saver(page).tap({ position: { x: 300, y: 100 } });
  await attach(page, info, "8 tapped");
  await tablet.reachMock(() => screen.brightness === 100);
  // Closed while it's dim, and opened again.
  await tablet.pass(12);
  await tablet.reachMock(() => screen.brightness === 40);
  await tablet.reload();
  await tablet.reachMock(() => screen.brightness === 100);

  await tablet.press("Settings");
  await tablet.press("Screensaver");
  await tablet.press("Center");
  await tablet.press("Photo 1");
  await expect(page.getByRole("dialog", { name: "Photo" }).locator("img")).toBeVisible();
  await attach(page, info, "9 one photo");
  await tablet.press("Remove");
  await expect(page.getByRole("button", { name: /^Photo \d/ })).toHaveCount(2);
  await tablet.pass(61);
  await expect(saver(page).locator("img")).toBeVisible();
  await attach(page, info, "10 with a large clock");
});

test("without a screensaver Ritual stays open, dims, and the first tap presses nothing", async ({
  page,
  tablet,
}, info) => {
  const decaid = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Screensaver");
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Off" }).tap();
  await attach(page, info, "11 no screensaver");
  await tablet.press("Done");
  const display = decaid.display.service.state;
  await tablet.press("Put the machine to sleep");
  await tablet.reachStatus("Asleep");
  await tablet.reachMock(() => display.brightness === 40);
  await expect(saver(page)).toHaveCount(0);
  await attach(page, info, "12 dim");
  // Right where a tab is.
  const box = (await page.getByRole("button", { name: "Coffee", exact: true }).boundingBox())!;
  const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await tap();
  await tablet.reachMock(() => display.brightness === 100);
  await expect(page.getByRole("button", { name: "Drinks", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Brighten the screen" })).toHaveCount(0);
  await tap();
  await expect(page.getByRole("button", { name: "Coffee", exact: true })).toHaveAttribute("aria-current", "page");
  await tablet.pass(61);
  await tablet.reachMock(() => display.brightness === 40);
});

/** How much of the light that the screen has is on, in percent, and a sum that tells one picture from another. */
const lightOf = (page: Page) =>
  saver(page)
    .locator("canvas")
    .evaluate((element: HTMLCanvasElement) => {
      const { data } = element.getContext("2d")!.getImageData(0, 0, element.width, element.height);
      let light = 0;
      let sum = 0;
      for (let index = 0; index < data.length; index += 4) {
        const now = data[index]! + data[index + 1]! + data[index + 2]!;
        light += now;
        sum = (sum * 31 + now) % 1_000_003;
      }
      return { light: (light / (data.length / 4) / 765) * 100, sum };
    });

test("a pattern from somebody's own shots moves, and stays dark", async ({ page, tablet }, info) => {
  const decaid = await tablet.open("normalShot");
  for (let day = 1; day <= 14; day++) {
    decaid.history.service.add({ id: `shot ${day}`, timestamp: new Date(2026, 11, day, 8).toISOString() });
  }
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Screensaver");
  await tablet.press("Pattern");
  // It measures for a few seconds first.
  await page.clock.runFor(6_000);
  await expect(page.getByText("Drawn from your last shots")).toBeVisible();
  await tablet.pass(1);
  await attach(page, info, "11 a pattern in the settings");
  expect(await cutOff(page)).toEqual([]);
  await tablet.press("Breath");
  await tablet.press("Silk");
  await tablet.press("Done");
  await tablet.press("Put the machine to sleep");
  const isDrawn = async () => (await saver(page).locator("canvas").count()) === 1 && (await lightOf(page)).light > 0.5;
  await tablet.reach(isDrawn);
  const before = await lightOf(page);
  // It could be on every night, so most of the screen has to be off.
  expect(before.light).toBeLessThan(6);
  await page.clock.runFor(2_000);
  expect((await lightOf(page)).sum).not.toBe(before.sum);
  await attach(page, info, "12 Silk");

  // The other one, as another tablet would choose it.
  const kept = decaid.store.service.state.kept.ritual!;
  kept.screensaver = { ...(kept.screensaver as object), pattern: "breath" };
  await tablet.reload();
  await tablet.reachStatus("Asleep");
  // Ritual was opened while it sleeps, so somebody may want something first.
  await page.clock.fastForward("01:01");
  await tablet.reach(isDrawn);
  expect((await lightOf(page)).light).toBeLessThan(6);
  await attach(page, info, "13 Breath");
});

test("paintings and a link, which are still there without the internet", async ({ page, tablet }, info) => {
  test.slow();
  const pictures: Buffer[] = [];
  for (const color of ["#5b7a99", "#99755b", "#6b8f5e"]) pictures.push((await photo(page, "a.jpg", color)).buffer);
  let asked = 0;
  const answer = (route: Route) =>
    route.fulfill({
      contentType: "image/jpeg",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: pictures[asked++ % pictures.length]!,
    });
  await page.route("https://images2.metmuseum.org/**", answer);
  await page.route("https://pictures.example/**", answer);
  const decaid = await tablet.open("normalShot");
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Screensaver");
  await tablet.press("Paintings");
  await attach(page, info, "14 no paintings yet");
  expect(asked).toBe(0);
  await tablet.press("Get paintings");
  await expect(page.getByRole("button", { name: "Heart of the Andes" }).locator("img")).toBeVisible();
  await expect(page.getByRole("button", { name: "Get new ones now" })).toBeEnabled();
  await attach(page, info, "15 paintings");
  expect(await cutOff(page)).toEqual([]);

  await tablet.press("Link");
  await page.getByLabel("Link", { exact: true }).and(page.locator("input")).fill("pictures.example/random");
  await tablet.press("Try it");
  await expect(page.getByText("It works, with 3 pictures")).toBeVisible();
  await attach(page, info, "16 a link");
  expect(await cutOff(page)).toEqual([]);

  await page.unroute("https://images2.metmuseum.org/**");
  await tablet.press("Paintings");
  await tablet.reachMock(() => "paintings" in (decaid.store.service.state.kept.ritual ?? {}));
  await tablet.pass(1);
  await tablet.press("Done");
  await tablet.press("Put the machine to sleep");
  await tablet.reach(() => saver(page).locator("img").first().isVisible());
  await saver(page).tap({ position: { x: 300, y: 400 } });
  await attach(page, info, "17 a painting, tapped");
});

test("each layout has room for its widgets, and for the buttons that a tap brings", async ({ page, tablet }, info) => {
  test.slow();
  const decaid = await tablet.open("normalShot");
  const early = { id: "early", time: "06:30", daysOfWeek: [], enabled: true };
  Object.assign(decaid.presence.service.state, { schedules: [early] });
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Screensaver");
  await page.getByLabel("Photos to add").setInputFiles([await photo(page, "a.jpg", "#c9b29a")]);
  await expect(page.getByRole("button", { name: /^Photo \d/ })).toHaveCount(1);
  await tablet.press("Corners");
  await page.getByRole("combobox", { name: "Top right" }).selectOption("Water");
  await page.getByRole("group", { name: "Layout" }).scrollIntoViewIfNeeded();
  await attach(page, info, "the widgets in the settings");
  expect(await cutOff(page)).toEqual([]);
  await tablet.reachMock(() => "screensaver" in (decaid.store.service.state.kept.ritual ?? {}));
  const kept = decaid.store.service.state.kept.ritual!;
  const refill = { mm: 132, size: 3, times: 3 };
  kept.waterUse = { refill };
  for (const layout of ["low", "wide", "center", "corners", "picture"]) {
    for (const isLow of [false, true]) {
      // What's at the bottom right makes the buttons go somewhere else.
      const [bottomLeft, bottomRight] = isLow ? ["none", "water"] : ["water", "none"];
      const widgets = { topLeft: "clock", topRight: "none", bottomLeft, bottomRight, wide: "clock" };
      kept.screensaver = { ...(kept.screensaver as object), layout, widgets, gray: isLow ? "always" : "never" };
      decaid.machine.service.state.waterLevel = millimeters(isLow ? 12 : 31);
      await tablet.reload();
      await tablet.reachText(isLow ? "Water 12mm" : "Water 31mm");
      await tablet.press("Put the machine to sleep");
      await tablet.reach(() => saver(page).locator("img").isVisible());
      await attach(page, info, `${layout}${isLow ? ", low water" : ""}`);
      await saver(page).tap({ position: { x: 300, y: 100 } });
      const wake = page.getByRole("button", { name: "Wake the machine" });
      await expect(wake).toBeVisible();
      await page.clock.runFor(1_000);
      await attach(page, info, `${layout}${isLow ? ", low water" : ""}, tapped`);
      const buttons = (await wake.locator("xpath=ancestor::*[@data-at]").boundingBox())!;
      const words = await saver(page)
        .locator("time, p")
        .evaluateAll((all) =>
          all.map((one) => {
            const range = document.createRange();
            range.selectNodeContents(one);
            const { left, right, top, bottom } = range.getBoundingClientRect();
            return { text: one.textContent, left, right, top, bottom };
          }),
        );
      const isBelow = (one: { left: number; right: number; top: number; bottom: number }) =>
        one.right > buttons.x &&
        one.left < buttons.x + buttons.width &&
        one.bottom > buttons.y &&
        one.top < buttons.y + buttons.height;
      expect(words.length > 0 && words.filter(isBelow)).toEqual([]);
      await wake.tap();
      await tablet.reach(async () => (await saver(page).count()) === 0);
    }
  }
});

test("every widget has room wherever it's put, in every font", async ({ page, tablet }, info) => {
  test.slow();
  const asked: string[] = [];
  await page.route("https://api.open-meteo.com/**", (route) => {
    asked.push(route.request().url());
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: {
        current: { temperature_2m: -11.6, weather_code: 73, is_day: 0 },
        daily: {
          time: ["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"],
          weather_code: [73, 2, 95, 61],
          temperature_2m_max: [-9, -10, 3, 21],
        },
      },
    });
  });
  const decaid = await tablet.open("normalShot");
  const now = await page.evaluate(() => new Date().getTime());
  const daysAgo = (days: number) => now - days * 86_400_000;
  const early = { id: "early", time: "06:30", daysOfWeek: [], enabled: true };
  Object.assign(decaid.presence.service.state, { schedules: [early] });
  const names = ["Finca El Paraiso Double Anaerobic", "Kiamabara", "Good Vibes"];
  for (const name of names) {
    const roastDate = new Date(daysAgo(9)).toISOString();
    decaid.coffees.service.add({ roaster: "Northside", name }, { weight: 340, weightRemaining: 285, roastDate });
  }
  for (let shot = 0; shot < 40; shot++) {
    const context = { coffeeName: names[1], coffeeRoaster: "Northside", targetDoseWeight: 18 };
    const timestamp = new Date(daysAgo(shot % 20)).toISOString();
    decaid.history.service.add({ id: `shot ${shot}`, timestamp, workflow: { context }, annotations: {} });
  }
  await tablet.reachStatus("Ready");
  await tablet.press("Settings");
  await tablet.press("Screensaver");
  await page.getByLabel("Photos to add").setInputFiles([await photo(page, "a.jpg", "#c9b29a")]);
  await expect(page.getByRole("button", { name: /^Photo \d/ })).toHaveCount(1);
  await tablet.press("Corners");
  await tablet.reachMock(() => "screensaver" in (decaid.store.service.state.kept.ritual ?? {}));
  await page.route("https://geocoding-api.open-meteo.com/**", (route) => {
    const one = { name: "Berlin", latitude: 52.5, longitude: 13.4, admin1: "State of Berlin", country: "Germany" };
    const others = ["New Hampshire", "Connecticut", "Maryland", "Wisconsin", "New Jersey"];
    const results = [one, ...others.map((admin1) => ({ ...one, admin1, country: "United States" }))];
    return route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { results } });
  });
  // The clock only came into this list with the layout.
  await expect(page.getByRole("combobox", { name: "Bottom left" })).toHaveValue("clock");
  // Each menu is where its widget will be.
  const menu = async (name: string) => (await page.getByRole("combobox", { name }).boundingBox())!;
  const [topLeft, topRight, bottomLeft] = [await menu("Top left"), await menu("Top right"), await menu("Bottom left")];
  expect([topRight.y, bottomLeft.x]).toEqual([topLeft.y, topLeft.x]);
  expect(topRight.x).toBeGreaterThan(topLeft.x + topLeft.width);
  expect(bottomLeft.y).toBeGreaterThan(topLeft.y + topLeft.height);
  // A clock that's always there has its place between them, or above them.
  const clock = async () => (await page.getByText("Clock", { exact: true }).and(page.locator("span")).boundingBox())!;
  await tablet.press("Low");
  const [low, left, right] = [await clock(), await menu("Bottom left"), await menu("Bottom right")];
  expect([low.y, right.y]).toEqual([left.y, left.y]);
  expect(low.x).toBeGreaterThanOrEqual(left.x + left.width);
  expect(right.x).toBeGreaterThanOrEqual(low.x + low.width);
  await attach(page, info, "the places in Low");
  await tablet.press("Center");
  expect((await menu("Bottom left")).y).toBeGreaterThanOrEqual((await clock()).y + low.height);
  await attach(page, info, "the places in Center");
  await tablet.press("Corners");
  await page.getByRole("combobox", { name: "Top right" }).selectOption("Weather");
  await tablet.press("Choose a city");
  await page.getByRole("textbox", { name: "City" }).fill("Berlin");
  await page.getByRole("textbox", { name: "City" }).press("Enter");
  await expect(page.getByRole("button", { name: /Wisconsin/ })).toBeVisible();
  await attach(page, info, "a city");
  await page.getByRole("button", { name: /Germany/ }).tap();
  await expect(page.getByRole("button", { name: "Berlin" })).toBeVisible();
  await attach(page, info, "the city in the settings");
  expect(await cutOff(page)).toEqual([]);
  const kept = decaid.store.service.state.kept.ritual!;
  const flush = "Cleaning/Forward Flush x5";
  const none = { topLeft: "none", topRight: "none", bottomLeft: "none", bottomRight: "none", wide: "none" };
  const screens = [
    { layout: "corners", topLeft: "cleaning", topRight: "weather", bottomLeft: "clock", bottomRight: "coffee" },
    { layout: "corners", topLeft: "insight", topRight: "coffee", bottomLeft: "weather", bottomRight: "cleaning" },
    { layout: "low", bottomLeft: "weather", bottomRight: "coffee" },
    { layout: "low", bottomLeft: "insight", bottomRight: "cleaning" },
    { layout: "low", bottomLeft: "coffee", bottomRight: "weather" },
    { layout: "wide", wide: "coffee", topLeft: "insight", topRight: "weather" },
    { layout: "wide", wide: "weather", topLeft: "cleaning", topRight: "insight" },
    { layout: "wide", wide: "insight", topLeft: "coffee", topRight: "water" },
    { layout: "wide", wide: "cleaning", topLeft: "weather" },
    { layout: "center", bottomLeft: "cleaning", bottomRight: "weather" },
    { layout: "center", bottomLeft: "coffee", bottomRight: "insight" },
  ];
  const clocks = ["geist", "outfit", "fraunces", "instrument", "oswald"];
  const fonts = ["geist", "newsreader", "jetbrains"];
  for (const [index, { layout, ...widgets }] of screens.entries()) {
    kept.cleanings = {
      done: { [flush]: daysAgo(index % 2 ? 9 : 4) },
      reminders: { [flush]: { every: 7, countsWaterOnly: false } },
    };
    kept.screensaver = {
      ...(kept.screensaver as object),
      layout,
      widgets: { ...none, ...widgets },
      clockFont: clocks[index % clocks.length],
      widgetFont: fonts[index % fonts.length],
      gray: index % 4 === 3 ? "always" : "never",
      weatherPlace: { name: "Winnipeg", latitude: 49.88, longitude: -97.15 },
    };
    await tablet.reload();
    await tablet.reachStatus("Ready");
    await tablet.press("Put the machine to sleep");
    await tablet.reach(() => saver(page).locator("img").isVisible());
    const places = saver(page).locator("[data-place][data-side]");
    await tablet.reach(async () => (await places.locator("p").count()) >= Object.keys(widgets).length);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await attach(page, info, `widgets ${index + 1}`);
    const boxes = await saver(page)
      .locator("p, b, time, [data-place][data-side] svg")
      .evaluateAll((all) =>
        all.map((one) => {
          // A line of words can be as wide as the page, but what's written in it isn't. A long name is cut off at its own edge.
          const range = document.createRange();
          range.selectNodeContents(one);
          const [words, box] = [range.getBoundingClientRect(), one.getBoundingClientRect()];
          const isDrawing = one.tagName === "svg";
          const { top, bottom } = box;
          const left = isDrawing ? box.left : Math.max(words.left, box.left);
          const right = isDrawing ? box.right : Math.min(words.right, box.right);
          const place = one.closest("[data-place]")?.getAttribute("data-place") ?? "clock";
          return { place, text: one.textContent, left, right, top, bottom };
        }),
      );
    const { width, height } = page.viewportSize()!;
    const isOutside = (one: (typeof boxes)[number]) =>
      one.left < 0 || one.top < 0 || one.right > width || one.bottom > height;
    expect(boxes.filter(isOutside)).toEqual([]);
    const isOver = (one: (typeof boxes)[number]) =>
      boxes.some(
        (other) =>
          other.place !== one.place &&
          one.left < other.right &&
          other.left < one.right &&
          one.top < other.bottom &&
          other.top < one.bottom,
      );
    expect(boxes.filter(isOver)).toEqual([]);
    await saver(page).tap({ position: { x: 300, y: 100 } });
    await page.clock.runFor(1_000);
    await tablet.press("Wake the machine");
    await tablet.reach(async () => (await saver(page).count()) === 0);
  }
  expect(asked[asked.length - 1]).toContain("latitude=49.88");
});
