// Starts the Decaid that decaid.lock.json pins, for the tests against a real one.

import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { chmod, mkdir, mkdtemp, open, rm } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { syncApp, type Computer, type DecaidLock } from "./sync.ts";

const run = promisify(execFile);

/** Decaid's API is always here. It can't be moved. */
const PORT = 8080;
/** It takes a few seconds. When it can't start, such as without a library, it shows that in its window and stays open. */
const STARTS_WITHIN_MS = 60_000;

/**
 * - `--serial` leaves Bluetooth off. Without it, Decaid could find the machine in your kitchen, and the tests start shots.
 * - `--no-account` keeps it away from a Decent account, and from the computer's keychain.
 */
const ARGUMENTS = ["--serial", "--bypass-onboarding", "--no-account"];

export interface RunningDecaid {
  /** Resolves once it's really gone. */
  stop(): Promise<void>;
}

/** Downloads the app if it isn't there yet, and returns what to run. */
export async function installApp(lock: DecaidLock, directory: string): Promise<string> {
  const computer = `${process.platform}-${process.arch}`;
  if (!isComputer(lock, computer)) {
    throw new Error(`decaid.lock.json has no Decaid for this computer, which is ${computer}.`);
  }
  const file = await syncApp(lock, computer, directory);
  if (computer === "linux-x64") {
    await chmod(file, 0o755);
    return file;
  }
  // Unpacked again each time, so that it's always the one whose hash was checked.
  const unpacked = join(directory, "app");
  await rm(unpacked, { recursive: true, force: true });
  await mkdir(unpacked, { recursive: true });
  await run("ditto", ["-x", "-k", file, unpacked]);
  return join(unpacked, "Decaid.app/Contents/MacOS/Decaid");
}

function isComputer(lock: DecaidLock, computer: string): computer is Computer {
  return computer !== "android" && computer in lock.apps;
}

/**
 * Sends everything that isn't for this computer to a port where nobody answers. Decaid updates its plugins and skins by itself, so
 * without this a test could fail one day because of somebody else's change.
 */
const OFFLINE = {
  http_proxy: "http://127.0.0.1:9",
  https_proxy: "http://127.0.0.1:9",
  no_proxy: "localhost,127.0.0.1",
};

interface StartOptions {
  /** Without the internet, so with the plugins that came with it, or that were there already. */
  readonly isOffline?: boolean;
}

/** Starts it, and waits until its API answers. Everything it prints goes to `log`. */
export async function startApp(
  executable: string,
  log: string,
  { isOffline = false }: StartOptions = {},
): Promise<RunningDecaid> {
  // The tests would be talking to whatever that is, and it could be a Decaid with a real machine.
  if (await isAnswering()) throw new Error(`Something is already using port ${PORT}. Stop it first.`);

  // On Linux it keeps its data in here. On a Mac it's in a sandbox, and always uses the same folder.
  const home = await mkdtemp(join(tmpdir(), "ritual-decaid-"));
  const output = await open(log, "a");
  const app = spawn(executable, ARGUMENTS, {
    stdio: ["ignore", output.fd, output.fd],
    env: {
      ...process.env,
      ...(isOffline ? OFFLINE : {}),
      HOME: home,
      XDG_DATA_HOME: home,
      XDG_CONFIG_HOME: home,
      APPIMAGE_EXTRACT_AND_RUN: "1",
    },
    // On Linux the app is a child of what's started here. As a group, they can be stopped together.
    detached: true,
  });
  const exited = once(app, "exit");
  await output.close();

  let hasExited = false;
  void exited.then(() => (hasExited = true));
  const stop = async () => {
    if (!hasExited && app.pid) process.kill(-app.pid);
    await exited;
    // On Linux what was started here is gone before the app is.
    while (await isAnswering()) await wait(100);
    await rm(home, { recursive: true, force: true });
  };
  const deadline = Date.now() + STARTS_WITHIN_MS;
  while (!(await isAnswering())) {
    if (hasExited || Date.now() > deadline) {
      await stop();
      throw new Error(`Decaid didn't start. What it said is in ${log}.`);
    }
    await wait(100);
  }
  return { stop };
}

async function isAnswering(): Promise<boolean> {
  const socket = connect(PORT, "127.0.0.1");
  try {
    await once(socket, "connect");
    return true;
  } catch {
    return false;
  } finally {
    socket.destroy();
  }
}
