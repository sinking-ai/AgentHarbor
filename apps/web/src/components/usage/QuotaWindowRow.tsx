import {
  formatSubscriptionUsageResetTime,
  subscriptionUsageTone,
} from "@t3tools/client-runtime/state/subscription-usage";
import type { ServerProviderSubscriptionUsageWindow } from "@t3tools/contracts";
import { useGT, useLocale, useMessages } from "gt-react";

import { cn } from "../../lib/utils";
import { formatCountdownLabel } from "../../timestampFormat";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { quotaPace } from "./quotaPace";
import { useQuotaWindowLabel } from "./quotaWindowLabel";

export function quotaPercent(used: number, showUsed: boolean, locale: string) {
  return ((showUsed ? used : 100 - used) / 100).toLocaleString(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
}

type MeterWindow = Pick<ServerProviderSubscriptionUsageWindow, "usedPercent" | "status">;

export function QuotaMeterFill({ row, showUsed }: { row: MeterWindow; showUsed: boolean }) {
  const tone = subscriptionUsageTone(row.usedPercent, row.status);
  return (
    <span
      className={cn(
        "block h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none starting:w-0!",
        tone === "error" ? "bg-error" : tone === "warning" ? "bg-warning" : "bg-info",
      )}
      style={{ width: (showUsed ? row.usedPercent : 100 - row.usedPercent) + "%" }}
    />
  );
}

export function QuotaWindowRow({
  row,
  checkedAt,
  now,
  showUsed,
  toggleUsed,
}: {
  readonly row: ServerProviderSubscriptionUsageWindow;
  readonly checkedAt: string;
  readonly now: number;
  readonly showUsed: boolean;
  readonly toggleUsed: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const label = useQuotaWindowLabel()(row.label);
  const resetAt = row.resetsAt && formatSubscriptionUsageResetTime(row.resetsAt, locale, now);
  const tone = subscriptionUsageTone(row.usedPercent, row.status);
  const pace = quotaPace(row, Date.parse(checkedAt), now);
  return (
    <div>
      <div className="flex items-center gap-2 tabular-nums">
        <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={showUsed ? row.usedPercent : 100 - row.usedPercent}
          className="relative h-1.5 w-15 shrink-0 overflow-hidden rounded-full bg-muted-foreground/20"
        >
          <QuotaMeterFill row={row} showUsed={showUsed} />
          {pace && row.usedPercent < 100 ? (
            <span
              data-slot="quota-pace"
              className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground"
              style={{
                left: (showUsed ? pace.elapsedPercent : 100 - pace.elapsedPercent) + "%",
              }}
            />
          ) : null}
        </div>
        {/* The labelled button in the header does the same, so the numbers stay out of the tab order. */}
        <button
          type="button"
          tabIndex={-1}
          onClick={toggleUsed}
          className={cn(
            "min-w-11 shrink-0 cursor-pointer text-end font-medium",
            tone === "error" && "text-error-foreground",
            tone === "warning" && "text-warning-foreground",
          )}
        >
          {quotaPercent(row.usedPercent, showUsed, locale)}
        </button>
        <span className="min-w-21 shrink-0 text-end text-2xs text-muted-foreground">
          {row.resetsAt && resetAt ? (
            <Tooltip>
              <TooltipTrigger render={<span />}>
                {formatCountdownLabel(Date.parse(row.resetsAt) - now, m)}
              </TooltipTrigger>
              <TooltipPopup>{gt("Resets {time}", { time: resetAt })}</TooltipPopup>
            </Tooltip>
          ) : null}
        </span>
      </div>
      {pace?.runsOutInMs ? (
        <p className="mt-0.5 text-2xs text-warning-foreground">
          {gt("At this pace it runs out in {time}", {
            time: formatCountdownLabel(pace.runsOutInMs, m),
          })}
        </p>
      ) : null}
    </div>
  );
}
