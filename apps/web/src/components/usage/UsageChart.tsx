import {
  formatUsageCost,
  usageProviderLabel,
  type UsageMetric,
  type UsagePeriod,
} from "@t3tools/client-runtime/state/localUsageSummary";
import { useGT, useLocale } from "gt-react";
import { cn } from "../../lib/utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  agentColor,
  compactTokens,
  inColorOrder,
  metricValue,
  shortCost,
  shortDay,
} from "./usageDisplay";

const LABELLED_DAYS = 7;

function useDayLabel(metric: UsageMetric) {
  const gt = useGT();
  const locale = useLocale();
  return (period: UsagePeriod) => {
    if (period.missing) return gt("Data unavailable");
    const value = metricValue(period.totals, metric);
    if (metric === "tokens") return compactTokens(value, locale);
    if (period.totals.unpricedRecords && !value) return gt("Unpriced");
    const amount = shortCost(value, locale);
    return period.totals.unpricedRecords ? `${amount} · ${gt("Partial estimate")}` : amount;
  };
}

function DayBar({
  period,
  metric,
  peak,
  label,
  labelled,
}: {
  readonly period: UsagePeriod;
  readonly metric: UsageMetric;
  readonly peak: number;
  readonly label: string;
  readonly labelled: boolean;
}) {
  const locale = useLocale();
  const agents = inColorOrder(period.providers).filter(([, t]) => metricValue(t, metric) > 0);
  const share = (metricValue(period.totals, metric) / peak) * 100;
  return (
    <Tooltip>
      <TooltipTrigger
        render={<div />}
        role="img"
        tabIndex={0}
        aria-label={`${period.key}: ${label}`}
        className="group flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {labelled && (share > 0 || period.missing) ? (
          <span
            aria-hidden
            className="pb-1 text-center text-2xs text-muted-foreground tabular-nums group-hover:text-foreground"
          >
            {label}
          </span>
        ) : null}
        <span
          className="mx-auto flex w-full max-w-10 shrink flex-col-reverse gap-0.5 overflow-hidden rounded-t-sm transition-[height] duration-300 ease-out motion-reduce:transition-none"
          style={{ height: `${share}%`, minHeight: share > 0 ? 2 : 0 }}
        >
          {agents.map(([agent, totals]) => (
            <span
              key={agent}
              className="min-h-px w-full"
              style={{ flexGrow: metricValue(totals, metric), backgroundColor: agentColor(agent) }}
            />
          ))}
        </span>
      </TooltipTrigger>
      <TooltipPopup>
        <div className="grid min-w-36 gap-1 tabular-nums">
          <div className="flex justify-between gap-4 font-medium">
            <span>{shortDay(period.key, locale)}</span>
            <span>{label}</span>
          </div>
          {agents.map(([agent, totals]) => (
            <div key={agent} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2 rounded-xs"
                style={{ backgroundColor: agentColor(agent) }}
              />
              <span className="me-auto">{usageProviderLabel(agent)}</span>
              <span>
                {metric === "tokens"
                  ? compactTokens(totals.totalTokens, locale)
                  : formatUsageCost(totals.costUsd, locale)}
              </span>
            </div>
          ))}
        </div>
      </TooltipPopup>
    </Tooltip>
  );
}

export function UsageChart({
  periods,
  metric,
}: {
  readonly periods: readonly UsagePeriod[];
  readonly metric: UsageMetric;
}) {
  const gt = useGT();
  const locale = useLocale();
  const dayLabel = useDayLabel(metric);
  const peak = Math.max(0, ...periods.map((p) => metricValue(p.totals, metric))) || 1;
  const labelled = periods.length <= LABELLED_DAYS;
  const last = periods.length - 1;
  return (
    <section aria-label={gt("Usage trend")}>
      <div
        className={cn("flex h-40 border-b border-border", labelled ? "gap-2 pt-5" : "gap-0.5")}
        role="group"
        aria-label={gt("Usage by agent")}
      >
        {periods.map((period) => (
          <DayBar
            key={period.key}
            period={period}
            metric={metric}
            peak={peak}
            label={dayLabel(period)}
            labelled={labelled}
          />
        ))}
      </div>
      <div
        aria-hidden
        className={cn(
          "flex pt-1.5 text-2xs text-muted-foreground tabular-nums",
          labelled ? "gap-2" : "gap-0.5",
        )}
      >
        {periods.map((period, i) => (
          <span key={period.key} className="flex min-w-0 flex-1 justify-center">
            {labelled || (last - i) % LABELLED_DAYS === 0 ? (
              <span className="whitespace-nowrap">{shortDay(period.key, locale)}</span>
            ) : null}
          </span>
        ))}
      </div>
    </section>
  );
}
