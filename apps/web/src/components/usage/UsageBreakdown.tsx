import { formatUsageCost } from "@t3tools/client-runtime/state/localUsageSummary";
import { ChevronDownIcon } from "lucide-react";
import { T, useGT, useLocale } from "gt-react";
import {
  usageProviderAvailable,
  usageProviderLabel,
  type UsageBreakdown as Breakdown,
  type UsageMetric,
  type UsageTotals,
} from "@t3tools/client-runtime/state/localUsageSummary";
import { agentColor, compactTokens, metricValue, shortCost } from "./usageDisplay";

function TokenDetails({ totals }: { readonly totals: UsageTotals }) {
  const locale = useLocale();
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
      <div>
        <dt className="text-muted-foreground">
          <T>Uncached input</T>
        </dt>
        <dd className="tabular-nums">{compactTokens(totals.uncachedInputTokens, locale)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">
          <T>Cached input</T>
        </dt>
        <dd className="tabular-nums">{compactTokens(totals.cachedInputTokens, locale)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">
          <T>Cache writes</T>
        </dt>
        <dd className="tabular-nums">{compactTokens(totals.cacheCreationTokens, locale)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">
          <T>Output</T>
        </dt>
        <dd className="tabular-nums">{compactTokens(totals.outputTokens, locale)}</dd>
      </div>
    </dl>
  );
}

function DetailRows({ items }: { readonly items: readonly (readonly [string, UsageTotals])[] }) {
  const gt = useGT();
  const locale = useLocale();
  const cost = (totals: UsageTotals) =>
    totals.unpricedRecords && !totals.costUsd ? gt("N/A") : formatUsageCost(totals.costUsd, locale);
  return (
    <>
      {items.map(([name, totals]) => (
        <div key={name} className="flex justify-between gap-3 py-1 text-sm">
          <span className="min-w-0 break-all text-muted-foreground">{name}</span>
          <span className="shrink-0 tabular-nums">
            {compactTokens(totals.totalTokens, locale)} · {cost(totals)}
          </span>
        </div>
      ))}
    </>
  );
}

function ProviderDetails({
  provider,
  environments,
}: {
  readonly provider: Breakdown;
  readonly environments: ReadonlyMap<string, string>;
}) {
  return (
    <div className="space-y-4 pt-4">
      <TokenDetails totals={provider.totals} />
      {provider.records > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="mb-2 text-sm font-medium">
              <T>Models</T>
            </h4>
            <DetailRows items={[...provider.models]} />
          </div>
          <div>
            <h4 className="mb-2 text-sm font-medium">
              <T>Environments</T>
            </h4>
            <DetailRows
              items={[...provider.environments].map(([id, totals]) => [
                environments.get(id) ?? id,
                totals,
              ])}
            />
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          <T>No local usage records in this time range.</T>
        </p>
      )}
    </div>
  );
}

function ProviderRow({
  provider,
  environments,
  share,
}: {
  readonly provider: Breakdown;
  readonly environments: ReadonlyMap<string, string>;
  readonly share: number;
}) {
  const gt = useGT();
  const locale = useLocale();
  const { totals } = provider;
  const available = usageProviderAvailable(provider);
  const unpriced = totals.unpricedRecords > 0;
  const cost =
    !available || (unpriced && totals.costUsd === 0)
      ? gt("N/A")
      : shortCost(totals.costUsd, locale) + (unpriced ? " *" : "");
  const status = provider.sources.every((source) => source.status === "missing")
    ? gt("No local records")
    : gt("Local statistics unavailable");
  return (
    <details className="group rounded-md open:bg-foreground/3">
      <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 gap-y-2 rounded-md px-2 py-2.5 hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring">
        <span className="flex min-w-0 items-center gap-2 font-medium">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-xs"
            style={{ backgroundColor: agentColor(provider.provider) }}
          />
          <span className="truncate">{usageProviderLabel(provider.provider)}</span>
        </span>
        <span className="text-sm tabular-nums">
          {available ? compactTokens(totals.totalTokens, locale) : gt("N/A")}
        </span>
        <span className="min-w-20 text-end text-sm text-muted-foreground tabular-nums">{cost}</span>
        <ChevronDownIcon
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden
        />
        <span
          aria-hidden
          className="col-span-full h-1 overflow-hidden rounded-full bg-foreground/8"
        >
          <span
            className="block h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${share}%`, backgroundColor: agentColor(provider.provider) }}
          />
        </span>
      </summary>
      <div className="px-2 pb-3">
        {available ? (
          <ProviderDetails provider={provider} environments={environments} />
        ) : (
          <p className="text-sm text-muted-foreground">{status}</p>
        )}
      </div>
    </details>
  );
}

export function UsageBreakdown({
  providers,
  environments,
  metric,
}: {
  readonly providers: readonly Breakdown[];
  readonly environments: ReadonlyMap<string, string>;
  readonly metric: UsageMetric;
}) {
  if (!providers.length) return null;
  const sorted = providers.toSorted(
    (a, b) => metricValue(b.totals, metric) - metricValue(a.totals, metric),
  );
  const total = sorted.reduce((sum, row) => sum + metricValue(row.totals, metric), 0) || 1;
  return (
    <section className="-mx-2">
      <h3 className="mb-1 px-2 text-sm font-medium">
        <T>Usage by agent</T>
      </h3>
      {sorted.map((provider) => (
        <ProviderRow
          key={provider.provider}
          provider={provider}
          environments={environments}
          share={(metricValue(provider.totals, metric) / total) * 100}
        />
      ))}
    </section>
  );
}
