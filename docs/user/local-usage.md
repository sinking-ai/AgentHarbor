# Local agent usage

Open **Token usage and cost** from the quota percentage at the bottom of the desktop sidebar, or select **Usage** in mobile navigation. When the current account has no quota to show, a chart icon takes its place and opens the page directly. The page adds the token usage reported by each selected AgentHarbor environment. With a Mac and three connected Linux environments selected, the total includes all four machines.

## Current account in the sidebar

The percentage at the bottom of the sidebar shows the lowest remaining percentage across active windows for the selected provider instance. Hover for a breakdown and reset times. Click it to see the plan, every quota and the time until reset for each account on this host, or to refresh an individual account after its cooldown. The current account comes first, followed by the accounts with the least remaining quota. Click a percentage to switch between used and remaining. The mark on each bar shows where even use would be by now. A warning appears only when the average pace so far would use up a quota well before it resets. Numbers more than an hour old show when they were updated. The sidebar uses session updates and requests missing limits once when visible for an authenticated provider that supports subscription queries. This requires provider management permission. The sidebar never substitutes a CodexBar account for the selected instance.

When a chat is idle, you can open the menu on another account's card and use it for the next message, if it is signed in and supports the same driver and model. This leaves your default selection unchanged.

In a saved chat, turn on **Switch once if this chat hits a limit** in the same menu to set a temporary backup. Keep the chat and sidebar open. When the server reports a quota failure for the current account, the app checks that switching is still allowed and selects the backup for your next message. It skips the switch if automatic recovery is scheduled. It never resends the failed message. Leaving the chat or hiding the sidebar clears the backup.

## Provider quotas on mobile

Choose **Check quotas** for a connected host in **Usage** in the mobile app. This asks [CodexBar](https://github.com/steipete/CodexBar) to check the accounts enabled on that host and may contact their providers. The button requires provider management permission. The report shows remaining percentages, reset times and credit balances when supplied. A shared limit may cover several models. Check the timestamp and click again for a new snapshot. Changing the local date range or refreshing the daily totals does not refresh quotas.

For the account attached to an individual provider instance, use **Check usage** in its settings or thread details when available. CodexBar may use a different account. Quotas stay separate across hosts because they may share a subscription.

Install a Dashboard v1 compatible CLI on the server (tested with 0.87.0). Put `codexbar` on the server's PATH or set `AGENTHARBOR_CODEXBAR_BIN` to its absolute path before starting the server. The development launcher also checks `.t3/codexbar/codexbar` in the repository. Run `codexbar config providers` as the server user to inspect enabled providers. To include Antigravity, run `codexbar config enable --provider antigravity` and ensure the account is signed in.

## Local totals

Choose **Today**, **7 days** (the default), or **30 days**. Each range includes today in each host's local time zone. On desktop and web, click the token or cost total to choose what the chart shows, and hover over a day to see each agent's share. The trend shows usage by date. Open **Daily report** for exact token counts and estimated costs, or expand an agent to see its models and environments. Two machines with copies of the same history each contribute their own usage to the total.

Each selected server needs terminal operation permission and a working `npx`. Opening the page or choosing **Refresh** runs ccusage against the history available to the server's OS user, including sessions started outside AgentHarbor. To check one machine, select only that environment and run this command there with the same user and time zone:

```sh
npx --yes ccusage@latest --last 30 --json --by-agent
```

Antigravity sessions started in AgentHarbor are stored in `~/.agentharbor/userdata/providers/antigravity` (or `providers/antigravity` under your custom state directory), and the page includes them. To include them in the command above, set `ANTIGRAVITY_DATA_DIR` to that directory plus the Antigravity directories you use, such as `~/.gemini/antigravity-cli`, separated by commas. Setting the variable replaces ccusage's default Antigravity locations.

The page uses each day's `totalTokens` and the USD estimate supplied by ccusage. A model breakdown includes only tokens assigned to a category. An agent’s reported total can also include unclassified tokens. When ccusage omits prices, its tokens still count. Switching date ranges reuses the same report.

The environment count shows how many selected machines have returned a fresh report. An offline machine, a failed command, or a missing permission leaves the other machines' totals visible. The last report appears while a fresh one loads. If a report fails, choose **Try again**. Use **Refresh** after restoring the connection or fixing the command.
