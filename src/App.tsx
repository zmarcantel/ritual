import { createEffect, Errored, Match, Show, Switch } from "solid-js";
import { BrewTab } from "./screens/BrewTab.tsx";
import { CleanTab } from "./screens/CleanTab.tsx";
import { CoffeeTab } from "./screens/CoffeeTab.tsx";
import { Companion } from "./screens/Companion.tsx";
import { DrinksTab } from "./screens/DrinksTab.tsx";
import { HotWaterTab } from "./screens/HotWaterTab.tsx";
import { Failed } from "./screens/Failed.tsx";
import { SteamTab } from "./screens/SteamTab.tsx";
import { Welcome } from "./screens/Welcome.tsx";
import { createWelcomed } from "./screens/welcomed.ts";
import { WrongMode } from "./screens/WrongMode.tsx";
import { AgainContext, createAgain } from "./drink/again.ts";
import { noticeBreaks } from "./drink/break.ts";
import { CalibratingContext, createCalibrating } from "./drink/calibrating.ts";
import { CleaningContext, createCleaning } from "./drink/cleaning.ts";
import { createChime } from "./drink/chime.ts";
import { createPlainSteam, PlainSteamContext } from "./drink/adjusted.ts";
import { createHotWater, TeaContext } from "./drink/hot-water.ts";
import { createSteeping } from "./drink/steeping.ts";
import { noteDrink } from "./drink/note-drink.ts";
import { learnRefill } from "./drink/learn-refill.ts";
import { learnWater } from "./drink/learn-water.ts";
import { createTank, TankContext } from "./drink/tank.ts";
import { createSharing, SharingContext } from "./drink/sharing.ts";
import { createShelf, ShelfContext } from "./drink/shelf.ts";
import { createTasting, TastingContext } from "./drink/tasting.ts";
import { createUnsaved, UnsavedContext } from "./drink/unsaved.ts";
import { tellMachine } from "./drink/tell-machine.ts";
import { createUnits, UnitsContext } from "./components/units.ts";
import { createKitchen, KitchenContext, useKitchen } from "./kitchen/kitchen.ts";
import { stopsAt } from "./kitchen/steaming.ts";
import { createDrink, DrinkContext } from "./drink/drink.ts";
import { createFit } from "./shell/fit.ts";
import { createBrightness } from "./shell/brightness.ts";
import { createFillNotice, type FillNotice } from "./shell/fill-notice.ts";
import { createSleeping, type Sleeping } from "./shell/asleep.ts";
import { DimScreen } from "./shell/DimScreen.tsx";
import { keepScreenOn } from "./shell/keep-on.ts";
import { SleepScreen } from "./shell/SleepScreen.tsx";
import { createGatherings, GatheringsContext } from "./pictures/gathering.ts";
import { createWakeUps, WakeUpsContext } from "./shell/wake-ups.ts";
import { createWeather, WeatherContext } from "./shell/weather.ts";
import { FillSheet } from "./shell/FillSheet.tsx";
import { Shell } from "./shell/Shell.tsx";
import { useStation } from "./station/context.ts";
import { createTheme, ThemeContext } from "./theme/theme.ts";

export function App() {
  const theme = createTheme();
  return (
    <ThemeContext value={theme}>
      <Errored fallback={(error) => <Failed error={error()} />}>
        <Screen />
      </Errored>
    </ThemeContext>
  );
}

function Screen() {
  const station = useStation();
  const welcomed = createWelcomed();
  // Here, so that a drink survives losing the connection for a moment.
  const kitchen = createKitchen(station);
  const cleaning = createCleaning(station, kitchen);
  const calibrating = createCalibrating(station, kitchen);
  const units = createUnits(() => kitchen.preferences.now.units);
  const drink = createDrink(station, kitchen, () => calibrating.milk !== undefined);
  noticeBreaks(station, () => {
    kitchen.milks.change((now) => ({ ...now, chosen: now.usual }));
    drink.startNew();
    shelf.backToUsual();
    hotWater.tea.forget();
    hotWater.changeAmount(undefined);
    steam.forget();
  });
  const shelf = createShelf(station, kitchen, drink);
  const again = createAgain(station, kitchen, shelf, drink);
  const tasting = createTasting(station, kitchen, shelf, drink);
  const unsaved = createUnsaved(kitchen, drink, tasting);
  const sharing = createSharing(station, kitchen, shelf, drink);
  const steam = createPlainSteam(kitchen);
  const steeping = createSteeping(createChime());
  const hotWater = createHotWater(station, kitchen, steeping, () => drink.waitsFor === "water");
  const tank = createTank(station, kitchen, shelf, drink, steam, hotWater);
  learnWater(station, kitchen);
  learnRefill(station, kitchen);
  noteDrink(station, kitchen, drink);
  tellMachine(station, () => {
    const { flow, temperature, seconds } = steam.now;
    return {
      steam: { flow, temperature, seconds: stopsAt(seconds, kitchen.steamOptions.now) },
      ...hotWater.settings,
      ...drink.settings,
      ...calibrating.settings,
    };
  });
  const wakeUps = createWakeUps(station, kitchen);
  const fillNotice = createFillNotice(station, tank, wakeUps);
  // Here too, so that it also stays asleep.
  const sleeping = createSleeping(station, () => fillNotice.shown !== "beforeSleep");
  createBrightness(station, kitchen, sleeping);
  // Here too, because new pictures come while the machine sleeps.
  const gatherings = createGatherings(station, kitchen);
  const weather = createWeather(kitchen);
  keepScreenOn(station, sleeping, wakeUps);
  createEffect(
    () => kitchen.brewing.now.whenNothingLands,
    (way) => station.guard.whenNothingLands(way),
  );
  const isNew = () => !welcomed.isWelcomed && (station.connection.type === "ready" || wrongMode() !== undefined);
  /** Narrowed to the kind that has a way out. */
  const wrongMode = () => (station.connection.type === "wrongMode" ? station.connection : undefined);
  return (
    <Switch>
      <Match when={station.connection.type === "connecting"}>
        <main class="message">
          <h1>Ritual</h1>
          <p role="status">Looking for Decaid…</p>
        </main>
      </Match>
      <Match when={station.connection.type === "lost"}>
        <main class="message">
          <h1>Ritual</h1>
          <p role="status">The connection to Decaid was lost. Trying again…</p>
        </main>
      </Match>
      <Match when={isNew()}>
        <Welcome onDone={() => welcomed.finish()} />
      </Match>
      <Match when={wrongMode()}>{(connection) => <WrongMode connection={connection()} />}</Match>
      <Match when={station.connection.type === "ready"}>
        <DrinkContext value={drink}>
          <KitchenContext value={kitchen}>
            <UnitsContext value={units}>
              <TeaContext value={{ hotWater, steeping }}>
                <ShelfContext value={shelf}>
                  <TastingContext value={tasting}>
                    <UnsavedContext value={unsaved}>
                      <SharingContext value={sharing}>
                        <PlainSteamContext value={steam}>
                          <CleaningContext value={cleaning}>
                            <CalibratingContext value={calibrating}>
                              <WakeUpsContext value={wakeUps}>
                                <GatheringsContext value={gatherings}>
                                  <TankContext value={tank}>
                                    <AgainContext value={again}>
                                      <WeatherContext value={weather}>
                                        <Ready sleeping={sleeping} fillNotice={fillNotice} />
                                      </WeatherContext>
                                    </AgainContext>
                                  </TankContext>
                                </GatheringsContext>
                              </WakeUpsContext>
                            </CalibratingContext>
                          </CleaningContext>
                        </PlainSteamContext>
                      </SharingContext>
                    </UnsavedContext>
                  </TastingContext>
                </ShelfContext>
              </TeaContext>
            </UnitsContext>
          </KitchenContext>
        </DrinkContext>
      </Match>
    </Switch>
  );
}

function Ready(props: { readonly sleeping: Sleeping; readonly fillNotice: FillNotice }) {
  const fit = createFit();
  const { screensaver } = useKitchen();
  const isAsleep = () => props.sleeping.screen !== "awake";
  const hasScreensaver = () => screensaver.now.shows !== "off";
  /** Narrowed to the kind that the shell is for. */
  const tablet = () => {
    const now = fit.now();
    return now.type === "tablet" ? now : undefined;
  };
  return (
    <Show when={tablet()} fallback={<Companion />}>
      {(now) => (
        <>
          <Shell
            fit={now()}
            keyboard={fit.keyboard()}
            isCovered={isAsleep() && hasScreensaver()}
            notice={
              <Show when={props.fillNotice.shown}>
                {(reason) => <FillSheet reason={reason()} onClose={() => props.fillNotice.close()} />}
              </Show>
            }
          >
            {(tab) => (
              <Switch>
                <Match when={tab.value === "drinks"}>
                  <DrinksTab />
                </Match>
                <Match when={tab.value === "brew"}>
                  <BrewTab />
                </Match>
                <Match when={tab.value === "steam"}>
                  <SteamTab />
                </Match>
                <Match when={tab.value === "hotWater"}>
                  <HotWaterTab />
                </Match>
                <Match when={tab.value === "clean"}>
                  <CleanTab />
                </Match>
                <Match when={tab.value === "coffee"}>
                  <CoffeeTab />
                </Match>
              </Switch>
            )}
          </Shell>
          <Show when={isAsleep() && hasScreensaver()}>
            <SleepScreen sleeping={props.sleeping} />
          </Show>
          <Show when={isAsleep() && !hasScreensaver()}>
            <DimScreen sleeping={props.sleeping} />
          </Show>
        </>
      )}
    </Show>
  );
}
