// With the real git, and a repository in a folder instead of on GitHub. Only `gh` is made up.
// @vitest-environment node

import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, test } from "vitest";
import { BOT, BRANCH, propose, type Run } from "./propose.ts";

interface PullRequest {
  title: string;
  body: string;
  state: "open" | "closed" | "merged";
}
let folder: string;
let work: string;
let pullRequests: PullRequest[];
let started: string[];
let nights: number;

/** Nobody's own git settings, such as signing or hooks. */
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
/** Commits made in the same second can be the same commit, so each night has its own date. */
const date = () => `2026-01-${String(nights + 1).padStart(2, "0")}T08:00:00Z`;
const git = async (...parameters: string[]) =>
  (
    await promisify(execFile)("git", parameters, {
      cwd: work,
      env: { ...env, GIT_AUTHOR_DATE: date(), GIT_COMMITTER_DATE: date() },
    })
  ).stdout.trim();
const commitAs = (email: string, message: string) =>
  git("-c", "user.name=Someone", "-c", `user.email=${email}`, "commit", "--allow-empty", "--all", "--message", message);

function gh([, action, ...rest]: string[]): string {
  const option = (name: string) => rest[rest.indexOf(name) + 1] ?? "";
  const about = () => ({ title: option("--title"), body: option("--body-file") });
  switch (action) {
    case "list": {
      const isListed = ({ state }: PullRequest) => (option("--state") === "open") === (state === "open");
      const listed = pullRequests.flatMap((each, index) =>
        isListed(each)
          ? [{ number: index + 1, title: each.title, mergedAt: each.state === "merged" ? "then" : null }]
          : [],
      );
      return JSON.stringify(listed);
    }
    case "create":
      pullRequests.push({ ...about(), state: "open" });
      return "";
    case "edit":
      Object.assign(pullRequests[Number(rest[0]) - 1]!, about());
      return "";
    case "close":
      pullRequests[Number(rest[0]) - 1]!.state = "closed";
      return "";
    case "run":
      started.push(rest[0]!);
      return "";
    default:
      throw new Error(`gh can't ${action} here.`);
  }
}
const run: Run = async (program, ...parameters) => (program === "gh" ? gh(parameters) : git(...parameters));

beforeEach(async () => {
  nights = 0;
  folder = await mkdtemp(join(tmpdir(), "ritual-propose-"));
  work = folder;
  await git("init", "--quiet", "--bare", "origin.git");
  await git("clone", "--quiet", "origin.git", "work");
  work = join(folder, "work");
  await git("switch", "--quiet", "--create", "main");
  await writeFile(join(work, "decaid.lock.json"), "v1");
  await git("add", ".");
  await commitAs("zoe@example.test", "The first");
  await git("push", "--quiet", "origin", "main");
  pullRequests = [];
  started = [];
});
afterEach(() => rm(folder, { recursive: true }));

/** What happens in a night: a fresh copy of main, with a newer lock if there's a newer Decaid. */
async function night(tag?: string) {
  nights++;
  await git("switch", "--quiet", "--force", "main");
  if (!tag) return propose(run, undefined);
  await writeFile(join(work, "decaid.lock.json"), tag);
  return propose(run, { tag, description: `About ${tag}` });
}
const branch = async () => (await git("ls-remote", "origin", BRANCH)).split(/\s/)[0];
const pinned = async () => {
  await git("fetch", "--quiet", "origin");
  return git("show", `origin/${BRANCH}:decaid.lock.json`);
};
const titleFor = (tag: string) => `update/decaid: pin Decaid ${tag}`;

test("nothing happens without a newer release", async () => {
  expect(await night()).toBe("nothing to do");
  expect(pullRequests).toEqual([]);
});

test("opens a pull request with only the lock file, and starts its checks", async () => {
  await writeFile(join(work, "stray.txt"), "left by a build");
  expect(await night("v2")).toBe("opened");
  expect(pullRequests).toEqual([{ title: titleFor("v2"), body: "About v2", state: "open" }]);
  expect(await pinned()).toBe("v2");
  expect(await git("diff", "--name-only", "main", `origin/${BRANCH}`)).toBe("decaid.lock.json");
  expect(await git("log", "-1", "--format=%an %ae %cn", `origin/${BRANCH}`)).toBe(
    `${BOT.name} ${BOT.email} ${BOT.name}`,
  );
  expect(started).toEqual(["ci.yml", "e2e.yml", "android.yml", "recipes.yml", "real-decaid.yml"]);
});

test("the next night changes nothing", async () => {
  await night("v2");
  const before = await branch();
  expect(await night("v2")).toBe("already up to date");
  expect(await branch()).toBe(before);
  expect(started).toHaveLength(5);
});

test("a newer release goes in the same pull request", async () => {
  await night("v2");
  expect(await night("v3")).toBe("updated");
  expect(pullRequests).toEqual([{ title: titleFor("v3"), body: "About v3", state: "open" }]);
  expect(await pinned()).toBe("v3");
  expect(await git("rev-list", "--count", `main..origin/${BRANCH}`)).toBe("1");
});

test("follows main, but keeps what was ticked off in the description", async () => {
  await night("v2");
  pullRequests[0]!.body = "ticked";
  await git("switch", "--quiet", "--force", "main");
  await commitAs("zoe@example.test", "Something else");
  await git("push", "--quiet", "origin", "main");
  expect(await night("v2")).toBe("updated");
  await git("fetch", "--quiet", "origin");
  expect(await git("rev-list", "--count", `origin/${BRANCH}..main`)).toBe("0");
  expect(pullRequests).toMatchObject([{ body: "ticked" }]);
  expect(started).toHaveLength(10);
});

test("closes the pull request, and removes the branch, when there's nothing newer any more", async () => {
  await night("v2");
  expect(await night()).toBe("closed");
  expect(pullRequests).toMatchObject([{ state: "closed" }]);
  expect(await branch()).toBe("");
});

test("cleans up the branch once it has been merged", async () => {
  await night("v2");
  pullRequests[0]!.state = "merged";
  expect(await night()).toBe("nothing to do");
  expect(await branch()).toBe("");
});

test("a release that was merged, and then taken back, gets a new pull request", async () => {
  await night("v2");
  pullRequests[0]!.state = "merged";
  expect(await night("v2")).toBe("opened");
  expect(pullRequests).toMatchObject([{ state: "merged" }, { state: "open" }]);
});

test("never touches a branch that someone else has worked on", async () => {
  await night("v2");
  await commitAs("zoe@example.test", "Follow the new API");
  await git("push", "--quiet", "origin", BRANCH);
  const theirs = await branch();
  for (const tag of ["v2", "v3", undefined]) expect(await night(tag)).toBe("left alone");
  expect(await branch()).toBe(theirs);
  expect(pullRequests).toEqual([{ title: titleFor("v2"), body: "About v2", state: "open" }]);
});

test("a release that was turned down stays so, but the next one gets a new pull request", async () => {
  await night("v2");
  pullRequests[0]!.state = "closed";
  expect(await night("v2")).toBe("turned down");
  expect(pullRequests).toHaveLength(1);
  expect(await night("v3")).toBe("opened");
  expect(pullRequests).toMatchObject([{ state: "closed" }, { title: titleFor("v3"), state: "open" }]);
});
