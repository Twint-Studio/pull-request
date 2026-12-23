const { parse, accept } = require("./glob");
const github = require("@actions/github");
const child = require("child_process");
const core = require("@actions/core");

function git(args, { soft = false, trim = true } = {}) {
  const result = child.spawnSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });

  if (result.error) throw result.error;

  if (result.status !== 0 && !soft) {
    const detail = (result.stderr || result.stdout || "").trim();
    throw new Error(`git ${args.join(" ")} failed${detail ? `: ${detail}` : ` with exit code ${result.status}`}`);
  }

  const stdout = result.stdout || "";
  return trim ? stdout.trim() : stdout;
}

function changes(paths) {
  const output = git(
    ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"],
    { trim: false }
  );

  const entries = output
    .split("\0")
    .filter(Boolean)
    .map((entry) => ({ status: entry.slice(0, 2), file: entry.slice(3) }));

  if (!paths) return entries;

  const patterns = parse(paths);
  return entries.filter(({ file }) => accept(file, patterns));
}

function staged() {
  const result = child.spawnSync("git", ["diff", "--cached", "--quiet"], { stdio: "ignore" });

  if (result.error) throw result.error;
  if (result.status === 0) return false;
  if (result.status === 1) return true;

  throw new Error(`git diff --cached --quiet failed with exit code ${result.status}`);
}

function resolve() {
  const input = core.getInput("base").trim();
  if (input) return input;

  const current = git(["symbolic-ref", "--quiet", "--short", "HEAD"], { soft: true });
  if (current) return current;

  const fallback = github.context.payload.repository?.default_branch;
  if (fallback) return fallback;

  const ref = github.context.ref || "";
  if (ref.startsWith("refs/heads/")) return ref.slice("refs/heads/".length);

  throw new Error("Could not determine the base branch; set the 'base' input");
}

function fetch(branch) {
  const ref = `refs/remotes/origin/${branch}`;

  try {
    git(["fetch", "--no-tags", "origin", `+refs/heads/${branch}:${ref}`]);
    return git(["rev-parse", "--verify", ref]);
  } catch (error) {
    core.debug(`Could not fetch existing branch '${branch}': ${error.message}`);
    return null;
  }
}

async function run() {
  try {
    const token = core.getInput("repo_token", { required: true });

    const branch = core.getInput("branch", { required: true }), base = resolve();
    if (branch === base) throw new Error(`The branch '${branch}' must be different from the base branch`);

    const title = core.getInput("title", { required: true });
    const body = core.getInput("body");
    const message = core.getInput("commit-message", { required: true });
    const paths = core.getInput("add-paths");

    const changed = changes(paths);
    if (changed.length === 0) {
      core.info("No changed files matched; nothing to do");
      return;
    }

    const files = changed
      .filter(({ status }) => !(status[0] === "D" && status[1] === " "))
      .map(({ file }) => file);

    if (files.length > 0) git(["add", "--", ...files]);

    if (!staged()) {
      core.info("No changes to commit; skipping branch update and pull request");
      return;
    }

    git(["checkout", "-B", branch]);
    git([
      "-c",
      "user.name=github-actions[bot]",
      "-c",
      "user.email=41898282+github-actions[bot]@users.noreply.github.com",
      "commit",
      "-m",
      message
    ]);

    const sha = fetch(branch);
    const args = [
      "push",
      sha ? `--force-with-lease=refs/heads/${branch}:${sha}` : `--force-with-lease=refs/heads/${branch}:`,
      "-u",
      "origin",
      `HEAD:refs/heads/${branch}`
    ];
    git(args);

    const { owner, repo } = github.context.repo;
    const octokit = github.getOctokit(token);

    const { data: pulls } = await octokit.rest.pulls.list({
      owner,
      repo,
      head: `${owner}:${branch}`,
      state: "open"
    });

    let pull = pulls[0];
    if (pull) {
      const { data } = await octokit.rest.pulls.update({
        owner,
        repo,
        pull_number: pull.number,
        title,
        body,
        base
      });
      pull = data;

      core.info(`Updated pull request #${pull.number}`);
    } else {
      const { data } = await octokit.rest.pulls.create({
        owner,
        repo,
        head: branch,
        base,
        title,
        body
      });
      pull = data;

      core.info(`Created pull request #${pull.number}`);
    }

    core.setOutput("branch", branch);
    core.setOutput("pull-request-number", String(pull.number));
    core.setOutput("pull-request-url", pull.html_url || "");
  } catch (error) {
    core.setFailed(error instanceof Error ? error.message : String(error));
  }
}

run();
