# Outside agents

Connect external agents (Claude Code or Codex in your terminal, ChatGPT, or any OAuth-capable MCP client) to your AgentHarbor environment over MCP to read projects/threads, launch and message threads, and monitor events.

## Recover a launch or find an archived thread

If a `t3_thread_launch` reply is lost, call `t3_thread_list` from the same caller in the same environment with the original `clientRequestId` and project. Use `allProjects: true` if you do not know the project. An empty result can mean the launch is still in flight. Reuse the same ID if you retry.

By default the list contains active threads. Use `archived: true` for archived threads only. Each includes `archivedAt`. Deleted threads never appear.

## Quick setup

Open the command palette (`Cmd/Ctrl+K`) and run **Use AgentHarbor in another app (MCP)** (or open **Settings → Sharing & access**), pick your app, and follow the prompts.

- Cloud assistants (like ChatGPT or Claude) must reach the environment from the internet: use the environment's HTTPS AgentHarbor Connect address. A Tailscale address only works from your own tailnet.
- To also reach other machines through the same connection, [link them](./remote-access.md#link-another-environment).
- To copy the raw MCP endpoint (`https://<environment-address>/mcp`; through AgentHarbor Connect it is the `/e/:endpointKey/mcp` endpoint on your AgentHarbor Connect server) of the machine you are on, use **MCP URL** in **Settings → Sharing & access**: it uses the AgentHarbor Connect address when linked, otherwise a `localhost` or `https://` address. For a saved remote environment, open its menu in **Settings → Environments → Copy MCP URL**. OAuth requires `https://` or `localhost` (plain `http://` LAN/Tailscale addresses cannot complete OAuth).

### CLI clients and ChatGPT

- **Claude Code**:
  ```sh
  claude mcp add --transport http t3 https://<environment-address>/mcp
  claude mcp login t3   # add --no-browser on headless hosts
  ```
- **Codex**:
  ```sh
  codex mcp add t3 --url https://<environment-address>/mcp
  codex mcp login t3    # add --no-browser on headless hosts
  ```
- **ChatGPT / other OAuth MCP clients**: Add a custom remote MCP server pointing to `https://<environment-address>/mcp` with **OAuth** authentication (no client ID or secret needed).

## Approve access and permissions

The first time an outside agent connects, approve its sign-in page (via the AgentHarbor Connect account the environment is linked to, an already-authorized browser, or a one-time pairing code from **Settings → Sharing & access** / `agentharbor auth pairing create`).

- **Read only**: Inspect projects, threads, providers, and models.
- **Supervised → Full access**: Also launch, message, and stop threads up to the granted permission mode. Managing [workflow runs](./workflows.md) or using approval-skipping agent modes requires **Full access** (or your policy's maximum mode).
- Sign-ins last **30 days**; revoke anytime in **Settings → Sharing & access**.

## Available tools and limits

Tools that act as a running AgentHarbor thread (`delegate_task`, `create_threads`, `request_secret`, `html_render`, `preview_*`, `device_*`, `t3_worktree_handoff`) only work for agents running **inside** AgentHarbor.

- Use `t3_thread_launch` + `t3_thread_wait` / `t3_thread_read` to run and follow work.
- Pass `projectId` or `threadId` explicitly (or `allProjects: true` on `t3_thread_list`).
- **MCP Events (`io.modelcontextprotocol/events`)**: Bots can poll, stream, or subscribe via HTTPS webhooks (up to 1-hour leases; latest 1,000 milestones buffered in memory) for turn, approval, guest, PR watch, and workflow events. For local webhook testing, set `T3CODE_MCP_WEBHOOK_ALLOWED_HOSTS=localhost,127.0.0.1` on the server.

## Host scripts (`agentharbor thread`)

On the server machine itself, drive threads directly without OAuth:

```sh
id=$(agentharbor thread start . "Find why the tests are slow")
agentharbor thread send "$id" "Now fix it" --wait
agentharbor thread show "$id"
agentharbor thread configure "$id" --provider codex --model gpt-5.5
agentharbor thread list
```

- Pass `--worktree <base-branch>`, `--title` / `--generate-title`, `--provider <id> --model <slug>`, `--option id=value` (e.g. `reasoningEffort=high` for Codex, `effort=high` for Claude), or `-` to read the prompt from stdin.
- `--wait` prints the reply and exits `1` on failure/stop or `2` when waiting for user input. Add `--json` for structured output including the thread ID.
- `agentharbor thread configure` prints a thread's provider and model. With `--provider` and `--model` (and `--option`), it saves them right away, as the `t3_thread_configure` tool does. A running turn keeps its model, and the next turn uses the new one. A running turn blocks a provider change.
- `agentharbor thread list` shows a thread that asked a question as `needs input`. `agentharbor thread send` answers that question instead of queuing a new turn.
