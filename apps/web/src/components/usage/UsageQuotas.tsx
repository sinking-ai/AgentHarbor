import { useQuotaWindowLabel } from "./quotaWindowLabel";
import { useAtom, useAtomValue } from "@effect/atom-react";
import { type EnvironmentId } from "@t3tools/contracts";
import { useGT, useLocale } from "gt-react";
import { Button } from "../ui/button";
import type { UsageView } from "./usageState";

export function UsageQuotas({ view }: { readonly view: UsageView }) {
  const gt = useGT();
  const hosts = useAtomValue(view.quotaHosts);
  if (!hosts.length) return null;
  return (
    <section className="space-y-3 text-sm" aria-label={gt("Provider quotas")}>
      {hosts.map((host) => (
        <HostQuotas key={host.id} view={view} id={host.id} label={host.label} />
      ))}
    </section>
  );
}

function HostQuotas({
  view,
  id,
  label,
}: {
  readonly view: UsageView;
  readonly id: EnvironmentId;
  readonly label: string;
}) {
  const gt = useGT();
  const locale = useLocale();
  const windowLabel = useQuotaWindowLabel();
  const [result, check] = useAtom(view.quotaAtom(id));
  const date = (value: string) =>
    new Date(value).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
  return (
    <div className="space-y-3 rounded-lg border border-border p-3" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <strong className="min-w-0 font-medium wrap-anywhere">{label}</strong>
        <Button
          size="sm"
          variant="outline"
          disabled={result.waiting}
          onClick={() => check(undefined)}
        >
          {result.waiting ? gt("Checking...") : gt("Check quotas")}
        </Button>
      </div>
      {result.waiting || result._tag === "Initial" ? null : result._tag === "Failure" ? (
        <p className="text-muted-foreground">
          {gt("Quota check failed. Check the CodexBar CLI and sign-in on this host.")}
        </p>
      ) : result.value.providers.length === 0 ? (
        <p className="text-muted-foreground">{gt("No enabled providers found in CodexBar.")}</p>
      ) : (
        result.value.providers.map((provider) => (
          <div key={provider.name} className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <span className="font-medium">{provider.name}</span>
              <span className="text-xs text-muted-foreground">
                {gt("As of {time}", { time: date(provider.updatedAt ?? result.value.generatedAt) })}
              </span>
            </div>
            {provider.failed || (!provider.credits && !provider.windows.length) ? (
              <p className="text-muted-foreground">{gt("Quota unavailable")}</p>
            ) : null}
            {provider.windows.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex flex-wrap justify-between gap-x-3">
                  <span className="wrap-anywhere">{windowLabel(row.label)}</span>
                  <span className="font-medium tabular-nums">
                    {gt("{percent} remaining", {
                      percent: (row.remainingPercent / 100).toLocaleString(locale, {
                        style: "percent",
                        maximumFractionDigits: 1,
                      }),
                    })}
                  </span>
                </div>
                <div
                  role="meter"
                  aria-label={windowLabel(row.label)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={row.remainingPercent}
                  className="h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={
                      row.remainingPercent <= 15 ? "h-full bg-warning" : "h-full bg-success"
                    }
                    style={{ width: row.remainingPercent + "%" }}
                  />
                </div>
                {row.resetAt ? (
                  <p className="text-xs text-muted-foreground">
                    {gt("Resets {time}", { time: date(row.resetAt) })}
                  </p>
                ) : null}
              </div>
            ))}
            {provider.credits ? (
              <p className="tabular-nums">
                {gt("Balance: {amount} {unit}", {
                  amount: provider.credits.remaining.toLocaleString(locale, {
                    maximumFractionDigits: 4,
                  }),
                  unit: provider.credits.unit,
                })}
              </p>
            ) : null}
          </div>
        ))
      )}
    </div>
  );
}
