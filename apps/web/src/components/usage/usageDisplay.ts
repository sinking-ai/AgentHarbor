import { formatUsageCost } from "@t3tools/client-runtime/state/localUsageSummary";
import type { UsageMetric, UsageTotals } from "@t3tools/client-runtime/state/localUsageSummary";

/** Fixed order: neighbours in a stacked bar stay apart for color-blind readers. */
const AGENT_COLORS: readonly (readonly [string, string])[] = [
  ["codex", "light-dark(#257de0, #338ced)"],
  ["claude", "light-dark(#f47230, #e76624)"],
  ["antigravity", "light-dark(#00b894, #00a888)"],
  ["opencode", "light-dark(#f2a600, #d28e05)"],
  ["cursor", "light-dark(#ee7fac, #e24d8b)"],
  ["pi", "light-dark(#008a17, #0aac23)"],
  ["dsh", "light-dark(#6a4ce2, #9887ef)"],
  ["muse", "light-dark(#ec4647, #eb6263)"],
];
const rank = (agent: string) => {
  const index = AGENT_COLORS.findIndex(([name]) => name === agent);
  return index < 0 ? AGENT_COLORS.length : index;
};

export const agentColor = (agent: string) =>
  AGENT_COLORS[rank(agent)]?.[1] ?? "var(--muted-foreground)";

export const inColorOrder = <T>(agents: Iterable<readonly [string, T]>) =>
  [...agents].sort(([a], [b]) => rank(a) - rank(b));

export const metricValue = (totals: UsageTotals, metric: UsageMetric) =>
  metric === "tokens" ? totals.totalTokens : totals.costUsd;

export const compactTokens = (value: number, locale: string, digits = 3) =>
  value.toLocaleString(locale, { notation: "compact", maximumSignificantDigits: digits });

export function shortCost(value: number, locale: string) {
  if (value < 100) return formatUsageCost(value, locale);
  return value.toLocaleString(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

/** A report date is a calendar day on its host, so it must not shift with this device's zone. */
export const shortDay = (period: string, locale: string) =>
  new Date(period + "T00:00:00Z").toLocaleDateString(locale, {
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  });
