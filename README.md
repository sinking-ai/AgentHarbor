# AgentHarbor

[简体中文](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Source releases](https://github.com/sinking-ai/AgentHarbor/releases)

Run coding agents locally, review their work in isolated Git worktrees, and track provider quotas from one workspace. Start in the browser or build the desktop app on a Mac.

AgentHarbor is an independent fork of [AgentVela](https://github.com/redwolf2019/AgentVela) at `fe0b40e519`. It integrates selected changes from [T3 Code](https://github.com/pingdotgg/t3code) through `c66b006c04`. Neither upstream publishes this fork.

## Run locally

Use Node.js 26.14.0 and pnpm 12.26.0. Install and sign in to a provider CLI on the machine that runs the agents.

```sh
git clone https://github.com/sinking-ai/AgentHarbor.git
cd AgentHarbor
pnpm install --frozen-lockfile
pnpm run dev --browser
```

New profiles list each project folder separately, even when several folders share a Git remote. The sidebar distinguishes duplicate names with parent folders, such as `work / api` and `test / api`. These labels leave saved titles intact. Existing profiles keep their saved grouping preferences. The grouped sidebar follows the configured project order, which defaults to your most recent message in each project. Project pickers still show pinned projects first.

In the [grouped sidebar](docs/user/thread-sidebar.md#sidebar-layout-and-organization), hover over a project or conversation to check its path. Collapse project folders together without hiding your open thread. Large folders expand 25 conversations at a time.

On a prepared Mac, double-click [AgentHarbor.command](AgentHarbor.command). Keep its terminal open and press Control+C to stop. The launcher uses the project-local Node runtime when present. Keep the pairing URL private. For Electron development use `pnpm run dev:desktop`. Cargo enables optional process monitoring.

The root development commands use `~/.agentharbor/userdata`, skip database seeding and disable application updates. Provider CLIs retain their own account settings. Some CLI names and platform integrations still reference AgentVela. Upstream releases do not update this checkout.

## Releases

Releases currently ship source code. To build an Apple silicon disk image, install Xcode Command Line Tools and stable Rust, then run `pnpm run dist:desktop:dmg:arm64` after installing dependencies. Local builds use ad hoc signing by default. macOS may ask again for Keychain access after a rebuild. Maintainers with a Developer ID Application certificate can reuse the same identity with `pnpm run dist:desktop:dmg:arm64 --signed`. This mode verifies the signature and app identifier. Notarization requires separate configuration.

## Integration notes

AgentVela supplies the [self-hosted relay](docs/operations/02_connect-setup.md), separate DeepSeek Harness and Grok CLI drivers, [local usage](docs/user/local-usage.md), [desktop Git history](docs/user/git-history.md) and [developer tools](docs/user/developer-tools.md).

These T3 Code changes were adapted to this checkout.

| Area                                                    | Behavior                                                                                                              | Source commits                                         |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [Multi-repo projects](docs/user/multi-repo-projects.md) | Carry a parent task folder’s repository selection and base branch into delegated worktrees in a plain project folder. | `f174ae4e9e`                                           |
| [Delegation](docs/user/subagents.md)                    | Count follow-ups once per child thread and separate mixed task outcomes in notifications.                             | `439021009b`, `9db8fed6d8`                             |
| [MCP](docs/user/outside-agents.md)                      | Look up a launch by caller-scoped request ID and list archived threads separately.                                    | `1213b520a0`, `515803e606`                             |
| Scheduled tasks                                         | Preserve weekday and interval cadence across clock changes and late polling.                                          | `9734cba6ce`, `4609234627`                             |
| [Workflows](docs/user/workflows.md)                     | Anchor interval triggers to their due time, snapshot weekdays and issue labels, and validate options.                 | `a83ce09905`, `d200741650`, `48de72d4ea`, `cfb31f6018` |

Use [CodexBar](https://github.com/steipete/CodexBar) for [provider quotas](docs/user/local-usage.md). Hosted T3 Connect, Jira and full cross-machine thread migration are outside this edition. Delegating a task to a linked machine remains supported.

[Development guide](docs/operations/00_development.md) · [MIT license](LICENSE)
