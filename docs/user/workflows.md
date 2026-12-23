# Workflows

Workflows (Labs) are durable TypeScript scripts that chain agents, code steps, schedules, webhooks, issue/PR triggers, and human approvals into multi-stage runs that survive server restarts. Each completed step is checkpointed so restarts resume where they left off.

Use a **scheduled task** for a single prompt on a timer or webhook; use a **workflow** for multi-stage pipelines (e.g., triage → fix → approval → release).

## Enable workflows

The paths below assume the AgentHarbor desktop app or `AgentHarbor.command`. For another server, use its configured data directory. The `agentharbor` command opens `~/.agentharbor` unless `T3CODE_HOME` or `--base-dir` names another folder.

Turn on **Settings → Labs → Workflows** on the server that will run them (or set `"workflowsEnabled": true` in `~/.agentharbor/userdata/settings.json` on headless servers). Existing runs pause while disabled and resume when re-enabled.

## Create a workflow

Place `.ts` files in `~/.agentharbor/workflows/` (or the path in `T3CODE_WORKFLOWS`). The server watches the folder and hot-reloads valid edits.

- **With an agent (recommended)**: Copy the [`t3-workflows` skill](../../skills/t3-workflows/SKILL.md) into your agent's skills folder (e.g. `~/.claude/skills/` or `~/.agents/skills/`) and describe what you want.
- **Directly**: Edit files in `~/.agentharbor/workflows/` or use **Definitions** on the Workflows page (**Open workflows** in the command palette; saving/deleting in the app requires terminal access).

Example (`~/.agentharbor/workflows/release.ts`):

```ts
const { workflow, step, ask, stop, title } = T3;

export default workflow(
  "release",
  { version: 1, payload: Schema.Struct({ name: Schema.String }) },
  Effect.fn(function* (payload) {
    yield* title(`Release ${payload.name}`);
    const notes = yield* step("notes", { returns: Schema.String }, Effect.succeed("3 fixes"));
    const answer = yield* ask("ship", {
      title: `Ship ${payload.name}? ${notes}`,
      choices: ["Ship", "Hold"],
    });
    if (Option.isNone(answer) || answer.value.choice !== "Ship") return yield* stop("held back");
    return { shipped: payload.name };
  }),
);
```

- `T3`, `Effect`, `Schema`, and `Option` are globals—no imports needed.
- Filenames may use letters, digits, `-`, `_`, and `.`. Dot-files and subfolders are ignored (put shared helpers in a subfolder; restart the server after editing imported helpers).
- **Versioning**: Keep older workflow versions defined while they have unfinished runs; bump `version` to deploy new steps alongside active runs.

## Team review

In the web or desktop app, click **Team mode** beside sidebar search and select the host, or use **Team review** on the Workflows page. If Workflows is off on that host, **Turn on team mode** enables it from the same dialog. You need terminal access and permission to read and operate agents. Pick a registered Git project and enter a review scope. The server resolves the revision (default `HEAD`) to a commit before starting the agents. Uncommitted files are excluded.

**Assign models** overrides the project default for this run. If the project has no default, the first selection fills all three roles. Change them individually as needed. The first launch installs the bundled template as `team-review.ts`. When an update ships a newer template, the next launch replaces a copy you have not edited. Finish or cancel the reviews still open first, because they need the earlier version. An edited file is preserved and blocks the launch. Check **Definitions** for conflicts. Retrying an unchanged submission in the same form uses the same request ID. After closing the form, check **Team tasks** for the run before submitting again.

Each host runs the two review agents for one task at a time, and fixes for one task at a time. Other tasks queue. A task waiting for your decision holds no place, so it never delays another project.

The panel shows up to six tasks, prioritizing questions and paused runs. Select a task to inspect the code review, test coverage, decision and implementation stages. Click a linked stage to open its agent thread. A stage says when its agent waits for your approval or answer. Both reports appear above the decision, with the findings listed and the evidence under **How it was checked**. The Workflows page also offers the full history, pause recovery and cancellation.

For manual CLI launches without the panel, under **Definitions**, select **Team review template** to open an unsaved copy of [team-review.ts](../../examples/workflows/team-review.ts). Save it on the host with the project. The template has no automatic triggers. Point your CLI at the same server and replace the example values with a registered project ID or absolute project path, a committed local Git ref, and the scope of the review. Use a commit SHA to keep all three worktrees on the same revision.

```sh
node apps/server/src/bin.ts workflow start team-review --base-dir "$HOME/.agentharbor" --input '{"project":"/path/to/repo","baseRef":"main","task":"Check retry handling in the sync worker"}' --key sync-review-1
```

The reviewer and tester run in parallel in separate worktrees, in [Auto](./permission-modes.md) with Plan mode. Codex reviews their commands itself, while Claude still asks about commands Plan mode does not allow. The agent that makes fixes runs in **Supervised**. Read both reports at the approval step. Choose **Stop** to finish or **Implement** to open a third worktree for fixes. Inspect the changes there before merging. Each agent has a 45-minute timeout. To override project defaults, add any of `reviewer`, `tester`, or `implementer` to the input with a value like `{"instanceId":"your-instance","model":"your-model"}`.

## CLI commands

```sh
agentharbor workflow start <name> --input '<json>' --key <key>
agentharbor workflow list [--status paused] [--tag <tag>] [--subject <url or id>]
agentharbor workflow show <run>
agentharbor workflow resume <run>
agentharbor workflow cancel <run> [--reason '<why>']
agentharbor workflow questions [--kind <kind>]
agentharbor workflow signal '{"choice":"yes"}' --run <run> --wait <name>
agentharbor workflow signal '<json>' --workflow <name> --channel <channel>
agentharbor workflow withdraw --run <run> --wait <name> [--reason '<why>']
agentharbor workflow hooks
agentharbor workflow store list
agentharbor workflow store set <key> '<json>'
```

- `--key` deduplicates starts across retries and version bumps.
- `signal` answers an open question or wakes a channel wait (signals sent before a channel wait are buffered for 7 days by default).
- `withdraw` cancels an open question so `ask` returns `None`.
- `store` reads/writes shared state persisted between runs.

## Questions, tags, and subjects

- **Question kinds & tags**: Declare `asks: { kindKey: "Label" }` in workflow options and pass `kind` to `ask(...)` to filter open questions under **Needs you** (and `agentharbor workflow questions --kind <kind>`). Use `tags([...])` to label runs for filtering.
- **Rich choices & links**: Pass `links: [{ label, url }]` and choice objects `{ value, description, requireReason }` to require an explanation before answering. Answers record `answeredAt` and `answeredBy`.
- **Subjects**: Call `subject(issueOrPrOrThreadOrUrl)` (or pass `{ subject }` to `start(...)`) to display and link the target item in run lists, issue/PR views, and `agentharbor workflow list --subject <url>`.

## Concurrency limits

- **Whole-workflow cap**: Set `concurrency: 4` in workflow options.
- **Step pools**: Wrap a section in `within("builders", { limit: 4 }, ...)` (`limit: 1` acts as a lock). Waiting runs show as **Queued** in FIFO order; resumed runs re-acquire their pools first.
- Avoid nesting `within` on the same pool name (or a workflow's own concurrency pool), and avoid holding a lock across `invoke` if the child needs the same pool. Step names starting with `@pool:` are reserved.

## Triggers

- **Schedules**: `every` runs on an interval; `daily` runs at a local time of day (skipped if missed by >10 minutes while offline).
- **Webhooks**: Run `agentharbor workflow hooks` to get each hook's secret path (prepend your server URL). Deduplicates retries by delivery header (e.g. `X-GitHub-Delivery`), rejects bodies >1 MiB, and rate-limits to 60 runs/min (`429`). Blocked if managed policy disables webhooks.
- **Issues & PRs**: Triggers automatically on new issues or PRs via **Settings → Source control & issues** (polled ~every minute; only items opened after the workflow first loads).

## Follow runs, agent threads, and failures

Open **Open workflows** from the command palette (web/desktop) to filter **Needs you**, **Running**, or **All**, inspect agent threads, answer questions, resume, or cancel runs.

- **Agent steps**: Each `agent` step runs in a regular thread (hidden from sidebar lists) that you can open live from the run. Supports custom `workspace`, `runtimeMode`, `interactionMode`, `title`, typed `returns`, and [linked environments](./remote-access.md#link-another-environment).
- **Retries & pausing**: Failed code steps auto-retry after 5, 20, and 80 minutes (or immediately on **Resume**). Failed or timed-out agent steps pause for manual resume (offline-start failures auto-retry). Cancelling stops active agent turns and child runs permanently.
- **Skipped runs**: Up to 500 skipped top-level runs are kept per workflow (configurable via **Settings → Labs → Skipped runs kept** or `"workflowSkippedRunsKept"` in `settings.json`).
- **Always-on requirement**: Runs only advance while the server that started them is online.
