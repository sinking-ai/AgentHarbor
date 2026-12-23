# CLI reference (`agentharbor`)

The `agentharbor` command runs and manages AgentHarbor servers, background services, remote access, threads, workflows, and diagnostics. Run `agentharbor --help` or `agentharbor <command> --help` for full flags.

See [Install](./install.md#command-line) for building `agentharbor` from source and putting it on your `PATH`.

## Running and connecting

| Command                                    | Description                                                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `agentharbor [path]` / `agentharbor start` | Start a foreground server and open the web app (optionally in a project directory).                                                     |
| `agentharbor serve`                        | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`).                            |
| `agentharbor app [path]`                   | Open a directory as a project/thread in the running desktop app.                                                                        |
| `agentharbor up`                           | Interactive setup for remote access (AgentHarbor Connect and/or LAN) plus background service (`--relay`, `--lan`, `--no-lan`, `--yes`). |
| `agentharbor relay`                        | Manage the AgentHarbor Connect link (`login`, `logout`, `link`, `unlink`, `status`).                                                    |
| `agentharbor status`                       | Show how other devices can reach this host (`--json`).                                                                                  |
| `agentharbor pair`                         | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                                           |

## Background service and updates

| Command                                         | Description                                                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentharbor service`                           | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `agentharbor update [version]`                  | Update `agentharbor` and the service (`--allow-downgrade`, `--yes`).                                                                                |
| `agentharbor install` / `agentharbor uninstall` | Install or remove the `agentharbor` launcher and background service (keeps `~/.agentharbor/userdata`).                                              |

## Threads, projects, and workflows

| Command                | Description                                                                                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentharbor thread`   | Script threads on the host (`start`, `send`, `show`, `configure`, `list`; supports `--wait`, `--json`, `--worktree`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-agentharbor-thread). |
| `agentharbor project`  | Manage projects on the host (e.g. `agentharbor project add <path> --track <folder>`).                                                                                                                                               |
| `agentharbor workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                                              |

## Environments, auth, themes, and policy

| Command                   | Description                                                                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentharbor environment` | Link or manage peer environments (`agentharbor environment link <addr> --pairing-code <code> --access <mode>`, `--from <file>`).                                |
| `agentharbor auth`        | Manage pairing codes, sessions, and AgentHarbor Connect device approvals (`pairing create`, `session list/revoke/issue`, `connect-device list/approve/revoke`). |
| `agentharbor theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                             |
| `agentharbor policy`      | Validate, inspect, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`).                       |

## Diagnostics and maintenance

| Command                     | Description                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `agentharbor doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`); names a settings file it cannot read. |
| `agentharbor browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `agentharbor trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `agentharbor triage`        | Launch Claude Code, Codex, or Antigravity in your terminal with the AgentHarbor triage playbook.           |
