import { formatUsageCost } from "@t3tools/client-runtime/state/localUsageSummary";
import { useState } from "react";
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { T, useGT, useLocale } from "gt-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogPanel,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "../ui/empty";
import { Skeleton } from "../ui/skeleton";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { UsageChart } from "./UsageChart";
import { UsageControls, UsageEnvironments, useEnvironmentStates } from "./UsageControls";
import { UsageBreakdown } from "./UsageBreakdown";
import { compactTokens, shortCost } from "./usageDisplay";
import { createUsageView, type UsageView } from "./usageState";

function Metric({
  label,
  value,
  exact,
  active,
  onSelect,
}: {
  readonly label: string;
  readonly value: string | null;
  readonly exact: string;
  readonly active: boolean;
  readonly onSelect: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<button type="button" />}
        aria-pressed={active}
        onClick={onSelect}
        className="cursor-pointer rounded-xl border border-transparent bg-foreground/4 px-4 py-3 text-start outline-none transition-colors hover:bg-foreground/7 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:border-info/60 aria-pressed:bg-info/8"
      >
        <span className="block text-sm text-muted-foreground">{label}</span>
        <span className="mt-1 block text-2xl font-semibold tabular-nums sm:text-3xl">
          {value ?? <Skeleton className="my-1 h-8 w-28" />}
        </span>
      </TooltipTrigger>
      {value ? <TooltipPopup>{exact}</TooltipPopup> : null}
    </Tooltip>
  );
}

function UsageMetrics({ view }: { readonly view: UsageView }) {
  const gt = useGT();
  const locale = useLocale();
  const { available, totals } = useAtomValue(view.summary);
  const metric = useAtomValue(view.metric);
  const setMetric = useAtomSet(view.metric);
  const unpriced = totals.unpricedRecords > 0 && totals.costUsd === 0;
  return (
    <section className="grid grid-cols-2 gap-3" aria-label={gt("Totals")}>
      <Metric
        label={gt("Processed tokens")}
        value={available ? compactTokens(totals.totalTokens, locale, 4) : null}
        exact={totals.totalTokens.toLocaleString(locale)}
        active={metric === "tokens"}
        onSelect={() => setMetric("tokens")}
      />
      <Metric
        label={gt("API equivalent cost estimate")}
        value={available ? (unpriced ? gt("N/A") : shortCost(totals.costUsd, locale)) : null}
        exact={gt("Estimated from API prices. Not what your plan charges.")}
        active={metric === "cost"}
        onSelect={() => setMetric("cost")}
      />
    </section>
  );
}

function UsageProblem({ view }: { readonly view: UsageView }) {
  const refresh = useAtomSet(view.revision);
  const { canRefresh } = useAtomValue(view.summary);
  const rows = useAtomValue(view.rows);
  const states = useEnvironmentStates();
  const only = rows.length === 1 ? rows[0] : undefined;
  return (
    <Empty size="compact">
      <EmptyHeader>
        <EmptyTitle>{(only && states[only.state]) ?? states.failed}</EmptyTitle>
        {canRefresh ? (
          <EmptyDescription>
            <T>
              The server runs npx to read usage. Check that Node.js and the network work there, then
              try again.
            </T>
          </EmptyDescription>
        ) : null}
      </EmptyHeader>
      {canRefresh ? (
        <Button size="sm" variant="outline" onClick={() => refresh((revision) => revision + 1)}>
          <T>Try again</T>
        </Button>
      ) : null}
    </Empty>
  );
}

function UsageSkeleton() {
  return (
    <div aria-hidden className="space-y-6">
      <div className="flex h-40 items-end gap-2">
        {[45, 70, 35, 85, 60, 95, 50].map((height) => (
          <div key={height} className="flex h-full flex-1 items-end justify-center">
            <Skeleton className="w-full max-w-10" style={{ height: `${height}%` }} />
          </div>
        ))}
      </div>
      <div className="space-y-3">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
    </div>
  );
}

function UsageDetails({ view }: { readonly view: UsageView }) {
  const summary = useAtomValue(view.summary);
  const environments = useAtomValue(view.rows);
  const metric = useAtomValue(view.metric);
  if (!summary.totals.totalTokens)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        <T>No dated usage records in this time range.</T>
      </p>
    );
  return (
    <>
      {summary.periods.length > 1 ? <UsageChart periods={summary.periods} metric={metric} /> : null}
      <UsageBreakdown
        providers={summary.providers}
        metric={metric}
        environments={new Map(environments.map((row) => [row.id, row.label]))}
      />
      {summary.totals.unpricedRecords > 0 ? (
        <p className="text-xs text-muted-foreground">
          <T>Some costs are unavailable. Their tokens are included.</T>
        </p>
      ) : null}
      {summary.periods.length > 1 ? <DailyReport view={view} /> : null}
    </>
  );
}

function UsageContent({ view }: { readonly view: UsageView }) {
  const { available, loading, ready, selected } = useAtomValue(view.summary);
  const failed = !available && !loading;
  return (
    <div className="space-y-6">
      <UsageControls view={view} />
      <UsageEnvironments view={view} />
      {failed ? (
        <UsageProblem view={view} />
      ) : (
        <>
          <UsageMetrics view={view} />
          {ready > 0 && ready < selected && !loading ? (
            <p className="text-sm text-muted-foreground">
              <T>Some environments are unavailable. Totals are partial.</T>
            </p>
          ) : null}
          {available ? <UsageDetails view={view} /> : <UsageSkeleton />}
        </>
      )}
    </div>
  );
}

export function UsageDialog({ onClose }: { readonly onClose: () => void }) {
  const [view] = useState(createUsageView);
  const gt = useGT();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="h-[min(46rem,calc(100dvh-3rem))] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            <T>Usage</T>
          </DialogTitle>
          <DialogDescription className="sr-only">
            {gt("Daily totals from the selected environments, using each host’s local dates.")}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <UsageContent view={view} />
        </DialogPanel>
      </DialogContent>
    </Dialog>
  );
}

function DailyReport({ view }: { readonly view: UsageView }) {
  const { periods } = useAtomValue(view.summary);
  const locale = useLocale();
  const gt = useGT();
  if (!periods.length) return null;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium">
        <T>Daily report</T>
      </summary>
      <table className="mt-3 w-full text-right text-sm tabular-nums">
        <thead>
          <tr>
            <th className="text-left">
              <T>Date</T>
            </th>
            <th>
              <T>Tokens</T>
            </th>
            <th>
              <T>Estimated cost</T>
            </th>
          </tr>
        </thead>
        <tbody>
          {periods.toReversed().map(({ key, totals }) => (
            <tr key={key} className="border-t border-border">
              <th className="py-2 text-left font-normal">{key}</th>
              <td>{totals.totalTokens.toLocaleString(locale)}</td>
              <td>
                {totals.unpricedRecords && !totals.costUsd
                  ? gt("Unpriced")
                  : formatUsageCost(totals.costUsd, locale)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
