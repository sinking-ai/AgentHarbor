# AgentHarbor

[简体中文](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Releases](https://github.com/sinking-ai/AgentHarbor/releases)

**Two agents check your code before you decide what to fix.** One reviews the code and the other checks the tests, each in its own Git worktree. You read both reports side by side, then choose whether a third agent applies the fixes.

AgentHarbor is a workspace for the coding agent CLIs you already use, including Codex, Claude Code, Cursor and OpenCode. Projects, conversations and reports are stored on your own machine, and the agents run under your own provider accounts.

![A finished team review. The code review lists 3 findings, the test coverage report lists 4, and the page asks whether to implement fixes.](assets/screenshots/team-review.webp)

This is an unedited run on a small demo project with bugs planted in it. The project's own 2 tests passed. In 2 minutes 33 seconds, including the time spent approving commands, the two agents reported that:

- `retry` calls the server 4 times when the limit is 3, and retries 4xx errors that its README says it never retries.
- One failed order rejects the whole batch, and the failure count is always 0.
- No test covers a failing order, the retry limit or 4xx and 5xx responses.

[Download for Mac](#download-for-mac) · [Run from source](#run-locally) · [Start a team review](#run-a-team-review)

## Download for Mac

On an Apple silicon Mac, download `AgentHarbor-<version>-arm64.dmg` from the [latest release](https://github.com/sinking-ai/AgentHarbor/releases/latest). Open it and drag AgentHarbor into Applications.

Apple has not notarized the app, so macOS blocks the first launch. Open it once, then go to **System Settings → Privacy & Security**, scroll to **Security** and click **Open Anyway**. The button stays there for about an hour.

## Run locally

Use Node.js 26.14.0 and pnpm 12.26.0. Install and sign in to a provider CLI on the machine that runs the agents.

```sh
git clone https://github.com/sinking-ai/AgentHarbor.git
cd AgentHarbor
pnpm install --frozen-lockfile
pnpm run dev --browser --home-dir ~/.agentharbor
```

`--home-dir ~/.agentharbor` opens the same projects and conversations as the desktop app. Quit the desktop app first, because only one of them can use that folder at a time. Leave the flag out when you work on AgentHarbor itself. Development data then stays in `~/.agentharbor/dev`.

New profiles list each project folder separately, even when several folders share a Git remote. The sidebar distinguishes duplicate names with parent folders, such as `work / api` and `test / api`. These labels leave saved titles intact. Existing profiles keep their saved grouping preferences. The grouped sidebar follows the configured project order, which defaults to your most recent message in each project. Project pickers still show pinned projects first.

In the [grouped sidebar](docs/user/thread-sidebar.md#sidebar-layout-and-organization), hover over a project or conversation to check its path. Collapse project folders together without hiding your open thread. Large folders expand 25 conversations at a time.

On a prepared Mac, double-click [AgentHarbor.command](AgentHarbor.command) to open the same data. Keep its terminal open and press Control+C to stop. The launcher uses the project-local Node runtime when present. Keep the pairing URL private. For Electron development use `pnpm run dev:desktop`. Cargo enables optional process monitoring.

The root development commands disable application updates. Provider CLIs retain their own account settings. The command is `agentharbor`. A launcher installed earlier as `agentvela` keeps working and updating. Upstream releases do not update this checkout.

## Run a team review

Click **Team mode** beside sidebar search or choose **Team review** on the Workflows page. The first time, click **Turn on team mode**, which enables Workflows on that host. Pick a Git project, describe what to check, and start the review. The default is the project's committed HEAD. Use **Assign models** to choose a different model for each role.

Two agents review the code and tests in separate worktrees. They run routine commands without asking when the provider supports [Auto](docs/user/permission-modes.md#provider-differences), and a stage that waits for you says so. The agent that makes fixes still asks. Open a task to read both reports and inspect each agent's thread. Choose **Stop** after the reports or **Implement** to start a third agent in a fresh worktree. Review the changes before merging. See the [team review guide](docs/user/workflows.md#team-review).

## Releases

Releases attach the Mac app and the `agentharbor` command for Apple silicon Macs. Other systems run from source. To build the disk image yourself, install Xcode Command Line Tools and stable Rust, then run `pnpm run dist:desktop:dmg:arm64` after installing dependencies. Local builds use ad hoc signing by default. macOS may ask again for Keychain access after a rebuild. Maintainers with a Developer ID Application certificate can reuse the same identity with `pnpm run dist:desktop:dmg:arm64 --signed`. This mode verifies the signature and app identifier. Notarization requires separate configuration.

## Integration notes

AgentHarbor is an independent fork of [AgentVela](https://github.com/redwolf2019/AgentVela) at `fe0b40e519`. It integrates selected changes from [T3 Code](https://github.com/pingdotgg/t3code) through `c66b006c04`. Neither upstream publishes this fork.

AgentVela supplies the [self-hosted relay](docs/operations/02_connect-setup.md), separate DeepSeek Harness and Grok CLI drivers, [local usage](docs/user/local-usage.md), [desktop Git history](docs/user/git-history.md) and [developer tools](docs/user/developer-tools.md).

These T3 Code changes were adapted to this checkout.

| Area                                                    | Behavior                                                                                                              | Source commits                                         |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [Multi-repo projects](docs/user/multi-repo-projects.md) | Carry a parent task folder’s repository selection and base branch into delegated worktrees in a plain project folder. | `f174ae4e9e`                                           |
| [Delegation](docs/user/subagents.md)                    | Count follow-ups once per child thread and separate mixed task outcomes in notifications.                             | `439021009b`, `9db8fed6d8`                             |
| [MCP](docs/user/outside-agents.md)                      | Look up a launch by caller-scoped request ID and list archived threads separately.                                    | `1213b520a0`, `515803e606`                             |
| Scheduled tasks                                         | Preserve weekday and interval cadence across clock changes and late polling.                                          | `9734cba6ce`, `4609234627`                             |
| [Workflows](docs/user/workflows.md)                     | Anchor interval triggers to their due time, snapshot weekdays and issue labels, and validate options.                 | `a83ce09905`, `d200741650`, `48de72d4ea`, `cfb31f6018` |

Check [plans and quotas](docs/user/local-usage.md) at the bottom of the desktop sidebar. The mobile app reads them through [CodexBar](https://github.com/steipete/CodexBar). Hosted T3 Connect, Jira and full cross-machine thread migration are outside this edition. Delegating a task to a linked machine remains supported.

[Development guide](docs/operations/00_development.md) · [MIT license](LICENSE)
