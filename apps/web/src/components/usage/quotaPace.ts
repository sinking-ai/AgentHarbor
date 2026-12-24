import type { ServerProviderSubscriptionUsageWindow } from "@t3tools/contracts";

const MIN_USED_PERCENT = 10;
const MIN_ELAPSED_SHARE = 0.05;
const MIN_SHORTFALL_SHARE = 0.1;

export interface QuotaPace {
  /** Share of the window that has passed, 0 to 100. Even use would have spent this much. */
  readonly elapsedPercent: number;
  /** Time until the quota is gone at the average rate so far, when that comes well before the reset. */
  readonly runsOutInMs: number | null;
}

/** The usage was true at `checkedAtMs`, so the rate is measured there and only then projected. */
export function quotaPace(
  row: Pick<
    ServerProviderSubscriptionUsageWindow,
    "usedPercent" | "resetsAt" | "windowDurationMins"
  >,
  checkedAtMs: number,
  now: number,
): QuotaPace | null {
  if (!row.resetsAt || !row.windowDurationMins) return null;
  const duration = row.windowDurationMins * 60_000;
  const resetsAt = Date.parse(row.resetsAt);
  const start = resetsAt - duration;
  if (!(now > start && now < resetsAt)) return null;
  const elapsedPercent = ((now - start) / duration) * 100;
  const measured = checkedAtMs - start;
  // Early in a window a single request would read as a run on the quota.
  if (
    row.usedPercent < MIN_USED_PERCENT ||
    row.usedPercent >= 100 ||
    !(measured >= duration * MIN_ELAPSED_SHARE)
  )
    return { elapsedPercent, runsOutInMs: null };
  const runsOutAt = checkedAtMs + ((100 - row.usedPercent) / row.usedPercent) * measured;
  const early = runsOutAt < resetsAt - duration * MIN_SHORTFALL_SHARE;
  return { elapsedPercent, runsOutInMs: early && runsOutAt > now ? runsOutAt - now : null };
}
