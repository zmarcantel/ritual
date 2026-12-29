// Keeps one pull request for the newest Decaid, and never more.

export const BRANCH = "chore/decaid-update";
/** GitHub's own account for workflows. It isn't a person's. */
export const BOT = { name: "github-actions[bot]", email: "41898282+github-actions[bot]@users.noreply.github.com" };
/** GitHub doesn't run these for a pull request that a workflow made, so they have to be started. */
const WORKFLOWS = ["ci.yml", "e2e.yml", "android.yml", "recipes.yml", "real-decaid.yml"];

export interface Update {
  readonly tag: string;
  /** The file with the pull request's description. */
  readonly description: string;
}

/** Runs a program and returns what it printed. Throws if it fails. */
export type Run = (program: "git" | "gh", ...parameters: string[]) => Promise<string>;

export type Outcome =
  | "nothing to do"
  | "opened"
  | "updated"
  | "already up to date"
  | "closed"
  /** Someone has been working on the branch, so it's theirs. */
  | "left alone"
  /** Someone closed the pull request for this release. The next release gets a new one. */
  | "turned down";

/**
 * With an update, `decaid.lock.json` has already been changed, and is all that's committed. Without one, the lock on the main
 * branch is right, and a pull request that's still open is closed.
 */
export async function propose(run: Run, update: Update | undefined): Promise<Outcome> {
  const remote = (await run("git", "ls-remote", "origin", `refs/heads/${BRANCH}`)).split(/\s/)[0] || undefined;
  if (remote) await run("git", "fetch", "origin", `+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}`);
  const authors = remote ? (await run("git", "log", "--format=%ae", `HEAD..${remote}`)).split("\n") : [];
  if (authors.some((email) => email !== "" && email !== BOT.email)) return "left alone";

  const listed = await run("gh", "pr", "list", "--head", BRANCH, "--state", "open", "--json", "number");
  const [open] = JSON.parse(listed) as { number: number }[];

  if (!update) {
    if (open) {
      const why = "There's no newer Decaid release to move to any more.";
      await run("gh", "pr", "close", String(open.number), "--comment", why);
    }
    if (remote) await run("git", "push", `--force-with-lease=${BRANCH}:${remote}`, "origin", `:refs/heads/${BRANCH}`);
    return open ? "closed" : "nothing to do";
  }

  const title = `update/decaid: pin Decaid ${update.tag}`;
  if (!open && (await wasTurnedDown(run, title))) return "turned down";

  await run("git", "switch", "--force-create", BRANCH);
  await run("git", "add", "decaid.lock.json");
  const as = ["-c", `user.name=${BOT.name}`, "-c", `user.email=${BOT.email}`];
  await run("git", ...as, "commit", "--message", title);

  // The same files on the same main branch: pushing would only run all the checks again.
  const isSame = remote !== undefined && (await identity(run, remote)) === (await identity(run, "HEAD"));
  // Only for another release, because someone may have ticked off some of the checks in the description. And before the push,
  // so that if this fails, the next night tries again.
  if (open && remote && (await lockIn(run, remote)) !== (await lockIn(run, "HEAD"))) {
    await run("gh", "pr", "edit", String(open.number), "--title", title, "--body-file", update.description);
  }
  if (!isSame) {
    // Fails if someone pushed to it since we looked. An empty hash means that there must be no such branch.
    await run("git", "push", `--force-with-lease=${BRANCH}:${remote ?? ""}`, "origin", `HEAD:refs/heads/${BRANCH}`);
  }
  if (!open) {
    const about = ["--title", title, "--body-file", update.description];
    await run("gh", "pr", "create", "--base", "main", "--head", BRANCH, ...about);
  }
  if (!isSame) for (const workflow of WORKFLOWS) await run("gh", "workflow", "run", workflow, "--ref", BRANCH);

  if (!open) return "opened";
  return isSame ? "already up to date" : "updated";
}

async function wasTurnedDown(run: Run, title: string): Promise<boolean> {
  const listed = await run("gh", "pr", "list", "--head", BRANCH, "--state", "closed", "--json", "title,mergedAt");
  const closed = JSON.parse(listed) as { title: string; mergedAt: string | null }[];
  return closed.some((each) => each.title === title && each.mergedAt === null);
}

/** A commit's files and what it's based on, but not when it was made. */
const identity = (run: Run, commit: string) => run("git", "log", "-1", "--format=%T %P", commit);
const lockIn = (run: Run, commit: string) => run("git", "rev-parse", `${commit}:decaid.lock.json`);
