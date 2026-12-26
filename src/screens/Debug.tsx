// Stands in for Ritual until it has screens of its own. It shows what the Station knows, and isn't designed.

import { For, Show, type ParentProps } from "solid-js";
import { CommandButton } from "../components/CommandButton.tsx";
import { Contained } from "../components/Contained.tsx";
import { Section } from "../components/Section.tsx";
import { useStation } from "../station/context.ts";
import { toDecaid } from "../station/grinder.ts";
import type { Readings } from "../station/machine-messages.ts";
import { isMaking, type MachineState, type Operation } from "../station/machine-state.ts";
import type { Machine } from "../station/machine.ts";
import type { Scale } from "../station/scale.ts";

const OPERATIONS: Readonly<Record<Operation, string>> = {
  espresso: "Espresso",
  steam: "Steam",
  hotWater: "Hot water",
  flush: "Flush",
};

export function Debug() {
  const station = useStation();
  return (
    <main class="debug">
      <h1>Ritual</h1>
      <Show when={station.machine} fallback={<p>No machine.</p>}>
        {(machine) => (
          <>
            <MachinePanel machine={machine()} />
            {/* By themselves, so that Stop is still there if the readings can't be shown. */}
            <Section title="Controls">
              <MachineControls machine={machine()} />
            </Section>
          </>
        )}
      </Show>
      <Show when={station.scale} fallback={<p>No scale.</p>}>
        {(scale) => <ScalePanel scale={scale()} />}
      </Show>
      <Section title="Sensors">
        <For each={station.sensors} fallback={<p>No sensors.</p>}>
          {(sensor) => (
            <dl>
              <Row name={sensor.name}>{sensor.kind.type}</Row>
              <For each={Object.entries(sensor.lastReading ?? {})}>
                {([name, value]) => <Row name={name}>{String(value)}</Row>}
              </For>
            </dl>
          )}
        </For>
      </Section>
      <Section title="Grinder">
        <p>{station.grinder.connected?.state ?? "No grinder connected."}</p>
        <ul>
          <For each={station.grinder.records}>
            {(record) => (
              <li>
                {toDecaid(record).model}
                <Show when={record.changedElsewhere}> (changed elsewhere)</Show>
              </li>
            )}
          </For>
        </ul>
      </Section>
      <Section title="Devices">
        <ul>
          <For each={station.devices}>
            {(device) => (
              <li>
                {device.name} ({device.type}): {device.state}
              </li>
            )}
          </For>
        </ul>
      </Section>
    </main>
  );
}

function MachinePanel(props: { readonly machine: Machine }) {
  return (
    <Section title="Machine">
      <Show when={props.machine.readings} fallback={<p>The machine isn't responding.</p>}>
        {(readings) => <MachineReadings readings={readings()} />}
      </Show>
      <dl>
        <Show when={props.machine.water}>
          {(water) => (
            <Row name="Water">
              {water().level.toFixed(0)} mm, refill at {water().refillLevel.toFixed(0)}
            </Row>
          )}
        </Show>
        <Show when={props.machine.profile}>
          {(profile) => (
            <Row name="Profile">
              {profile().title}, {profile().steps.length} steps
            </Row>
          )}
        </Show>
        <Show when={props.machine.shotSettings}>
          {(settings) => (
            <>
              <Row name="Steam">
                {settings().steam.temperature} °C, {settings().steam.duration} s
              </Row>
              <Row name="Hot water">
                {settings().hotWater.temperature} °C, {settings().hotWater.volume} ml
              </Row>
            </>
          )}
        </Show>
        <Show when={props.machine.capabilities}>
          {(capabilities) => <Row name="Capabilities">{[...capabilities()].join(", ") || "none"}</Row>}
        </Show>
      </dl>
    </Section>
  );
}

function MachineReadings(props: { readonly readings: Readings }) {
  return (
    <>
      <p role="status">{describe(props.readings.state)}</p>
      <dl>
        <Row name="Pressure">
          {props.readings.pressure.toFixed(1)} bar (target {props.readings.targetPressure.toFixed(1)})
        </Row>
        <Row name="Flow">
          {props.readings.flow.toFixed(1)} ml/s (target {props.readings.targetFlow.toFixed(1)})
        </Row>
        <Row name="Group">
          {props.readings.groupTemperature.toFixed(1)} °C (target {props.readings.targetGroupTemperature.toFixed(1)})
        </Row>
        <Row name="Mix">
          {props.readings.mixTemperature.toFixed(1)} °C (target {props.readings.targetMixTemperature.toFixed(1)})
        </Row>
        <Row name="Steam heater">{props.readings.steamTemperature.toFixed(0)} °C</Row>
        <Row name="Profile step">{props.readings.profileStep + 1}</Row>
      </dl>
    </>
  );
}

function MachineControls(props: { readonly machine: Machine }) {
  const state = () => props.machine.readings?.state;
  const isAsleep = () => state()?.type === "sleeping";
  /** Not while it's making something, or when we can't tell. */
  const canStart = () => {
    const now = state();
    return now !== undefined && !isMaking(now);
  };
  const fromScreen = () => (props.machine.starting.type === "fromScreen" ? props.machine.starting : undefined);
  return (
    <div class="controls">
      <Show when={!isAsleep()} fallback={<CommandButton command={() => props.machine.wake()}>Wake</CommandButton>}>
        {/* Also when the machine isn't responding, because it may still be making something. */}
        <CommandButton canRepeat command={() => props.machine.stop()}>
          Stop
        </CommandButton>
        <Show when={canStart()}>
          <Show when={fromScreen()} fallback={<p>Tap the group head to start.</p>}>
            {(starting) => (
              <For each={Object.keys(OPERATIONS) as Operation[]}>
                {(what) => (
                  <CommandButton command={() => starting().start(what)}>
                    Start {OPERATIONS[what].toLowerCase()}
                  </CommandButton>
                )}
              </For>
            )}
          </Show>
        </Show>
        <CommandButton command={() => props.machine.sleep()}>Sleep</CommandButton>
      </Show>
    </div>
  );
}

function ScalePanel(props: { readonly scale: Scale }) {
  return (
    <Section title="Scale">
      <Show when={props.scale.readings} fallback={<p>The scale isn't responding.</p>}>
        {(readings) => (
          <dl>
            <Row name="Weight">{readings().weight.toFixed(1)} g</Row>
            <Row name="Flow">{readings().flow.toFixed(1)} g/s</Row>
            <Show when={readings().battery !== undefined}>
              <Row name="Battery">{readings().battery}%</Row>
            </Show>
          </dl>
        )}
      </Show>
      <div class="controls">
        <CommandButton command={() => props.scale.tare()}>Tare</CommandButton>
      </div>
    </Section>
  );
}

function Row(props: ParentProps<{ readonly name: string }>) {
  return (
    <div>
      <dt>{props.name}</dt>
      <dd>
        <Contained what={props.name}>{props.children}</Contained>
      </dd>
    </div>
  );
}

function describe(state: MachineState): string {
  switch (state.type) {
    case "sleeping":
      return "Asleep";
    case "heating":
      return "Heating";
    case "ready":
      return "Ready";
    case "needsWater":
      return "Needs water";
    case "error":
      return `Error: ${state.reason}`;
    case "busy":
      return `Busy: ${state.task}`;
    default:
      return `${OPERATIONS[state.type]}: ${state.phase}`;
  }
}
