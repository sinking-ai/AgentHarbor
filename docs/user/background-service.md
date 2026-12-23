# Running AgentHarbor in the background

Run AgentHarbor as a background user service on Linux, macOS, or Windows so your host stays reachable without keeping a terminal open.

## Manage the service

Install the `agentharbor` CLI first ([Command line](./install.md#command-line)), then run these commands on the host machine:

| Task                                    | Command                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------- |
| Set up access from other devices        | `agentharbor up`                                                            |
| Check how other devices reach it        | `agentharbor status`                                                        |
| Install and start (or repair)           | `agentharbor service install`                                               |
| Check status and log path               | `agentharbor service status`                                                |
| Restart                                 | `agentharbor service restart`                                               |
| Stop and remove from startup            | `agentharbor service uninstall`                                             |
| Remove service, launcher, and downloads | `agentharbor uninstall` (keeps `~/.agentharbor/userdata` and `service.env`) |

- Pairing codes are never written to logs; run `agentharbor pair` or `agentharbor up` on the host to connect a device.

## Local network access

New services bind to localhost only. Run `agentharbor up --lan` (sets `T3CODE_LAN=true` in `service.env`) to listen on LAN and Tailscale addresses for direct desktop/mobile connections, or `agentharbor up --no-lan` to disable it. Anyone on that network can reach the port (gated by pairing). `T3CODE_HOST` overrides `T3CODE_LAN`. Other devices can also reach it through AgentHarbor Connect.

## Configure the service environment

Add `KEY=VALUE` entries to `service.env` in your AgentHarbor home directory (`~/.agentharbor/service.env` by default). Values are literal (quote spaces or `#`; no shell expansion) and survive installs and updates.

```dotenv
T3CODE_PORT=3773
T3CODE_HOST=127.0.0.1
```

- `PATH`, `T3CODE_HOME`, `T3_BOOT_SERVICE_UNIT`, and `T3_SERVICE_LAUNCHER_CONTEXT` cannot be overridden here.
- Run `agentharbor service restart` after editing (and `chmod 600 ~/.agentharbor/service.env` if it holds secrets).

## Platform support

- **Linux**: Requires systemd user services with lingering enabled so AgentHarbor starts at boot and survives logout.
- **macOS**: Starts at login, stops at logout. Keep the Mac logged in and awake for unattended access. If agents can't read Desktop/Documents/Downloads, grant Full Disk Access to the `agentvela` path in `~/Library/LaunchAgents/io.github.redwolf2019.agentvela.service.plist`.
- **Windows**: Runs windowless via Task Scheduler (`agentvela-<domain>-<user>`) while signed in and auto-restarts on exit. Lock the screen instead of signing out for unattended access.

> Note: `agentharbor up --relay` installs the service when you set up AgentHarbor Connect, but the two are managed separately. Unlinking from AgentHarbor Connect (`agentharbor relay unlink`) does not stop or uninstall the service.

## Keep the server responsive under memory pressure (Linux)

On Linux, agents run at lower priority than the server, but heavy memory use can still trigger the OOM killer. Run as your normal user:

```sh
agentharbor service protect
```

It previews system changes, asks for confirmation and `sudo`, and optionally protects Tailscale and SSH too. Run `agentharbor service restart` for OOM-killer protection to take effect, or `agentharbor service protect --undo` to remove it.

## Troubleshooting

Run `agentharbor service status` on the host to see the log path and health checks:

| Status                                 | Fix                                                                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `linger-disabled`                      | Run `sudo loginctl enable-linger "$(id -un)"` (or `ssh -t your-server '...'`), then retry setup as your normal user. Never run AgentHarbor as root. |
| `linger-unavailable`                   | Check `loginctl show-user "$(id -un)" --property=Linger` and verify `systemd-logind`.                                                               |
| `user-manager-unavailable`             | Run `systemctl --user status` in a login session to verify systemd user support.                                                                    |
| `service-disabled` / `service-stopped` | Check the log and `systemctl --user status agentvela.service`, then run `agentharbor service install`.                                              |
| `restart-pending`                      | Run `agentharbor service restart` to switch to the newly installed version.                                                                         |

For AgentHarbor Connect failures after linking, see [AgentHarbor Connect troubleshooting](./t3-connect-troubleshooting.md).

## Reclaim database space

AgentHarbor automatically prunes old internal history while keeping conversations. Older databases that still hold freed space show a **Reclaim** button in **Settings → Maintenance** when at least 1 GiB is reclaimable (pauses the server/agents during repair).

For manually started servers (or CLI use), stop any hand-started server or desktop app and run:

```sh
agentharbor doctor          # Interactive repair (auto-stops/restarts a background service)
agentharbor doctor --dry-run
agentharbor doctor --fix    # Non-interactive recommended repairs
```

- Needs free disk space of ~2× active data size (in `TMPDIR`/`/var/tmp` and beside the database). Large databases can take over an hour.
- `agentharbor doctor` optionally offers to remove the legacy pre-0.1.0 `state.sqlite` backup only when all active projects and threads exist in the current database (`--fix` never deletes it automatically).
