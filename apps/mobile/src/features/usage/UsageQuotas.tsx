import { useAtom, useAtomValue } from "@effect/atom-react";
import { type EnvironmentId } from "@t3tools/contracts";
import { useGT, useLocale } from "gt-react-native";
import { View } from "react-native";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import type { UsageView } from "./usageState";

export function UsageQuotas({ view }: { readonly view: UsageView }) {
  const gt = useGT();
  const hosts = useAtomValue(view.quotaHosts);
  if (!hosts.length) return null;
  return (
    <View className="gap-3 border-y border-border py-4">
      <Text textRole="body" className="font-t3-semibold">
        {gt("Provider quotas")}
      </Text>
      <Text textRole="footnote" className="text-foreground-muted">
        {gt(
          "Checks the accounts enabled in CodexBar on each host. These may differ from your chat account.",
        )}
      </Text>
      {hosts.map((host) => (
        <HostQuotas key={host.id} view={view} id={host.id} label={host.label} />
      ))}
    </View>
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
  const [result, check] = useAtom(view.quotaAtom(id));
  const date = (value: string) =>
    new Date(value).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
  return (
    <View className="gap-3 rounded-lg border border-border p-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text textRole="body" className="flex-1 font-t3-medium">
          {label}
        </Text>
        <Button
          icon="arrow.clockwise"
          disabled={result.waiting}
          onPress={() => check(undefined)}
          label={result.waiting ? gt("Checking...") : gt("Check quotas")}
        />
      </View>
      {result.waiting || result._tag === "Initial" ? null : result._tag === "Failure" ? (
        <Text textRole="footnote" className="text-foreground-muted">
          {gt("Quota check failed. Check the CodexBar CLI and sign-in on this host.")}
        </Text>
      ) : result.value.providers.length === 0 ? (
        <Text textRole="footnote" className="text-foreground-muted">
          {gt("No enabled providers found in CodexBar.")}
        </Text>
      ) : (
        result.value.providers.map((provider) => (
          <View key={provider.name} className="gap-2 border-t border-border pt-3">
            <View className="flex-row flex-wrap items-baseline justify-between gap-1">
              <Text textRole="footnote" className="font-t3-medium">
                {provider.name}
              </Text>
              <Text textRole="footnote" className="text-foreground-muted">
                {gt("As of {time}", { time: date(provider.updatedAt ?? result.value.generatedAt) })}
              </Text>
            </View>
            {provider.failed || (!provider.credits && !provider.windows.length) ? (
              <Text textRole="footnote" className="text-foreground-muted">
                {gt("Quota unavailable")}
              </Text>
            ) : null}
            {provider.windows.map((row) => (
              <View key={row.label} className="gap-1">
                <View className="flex-row flex-wrap justify-between gap-x-3">
                  <Text textRole="footnote" className="shrink">
                    {row.label}
                  </Text>
                  <Text textRole="footnote" className="font-t3-medium tabular-nums">
                    {gt("{percent} remaining", {
                      percent: (row.remainingPercent / 100).toLocaleString(locale, {
                        style: "percent",
                        maximumFractionDigits: 1,
                      }),
                    })}
                  </Text>
                </View>
                <View
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel={row.label}
                  accessibilityValue={{ min: 0, max: 100, now: row.remainingPercent }}
                  className="h-1.5 overflow-hidden rounded-full bg-border"
                >
                  <View
                    className={
                      row.remainingPercent <= 15
                        ? "h-full bg-warning-foreground"
                        : "h-full bg-foreground"
                    }
                    style={{ width: `${row.remainingPercent}%` }}
                  />
                </View>
                {row.resetAt ? (
                  <Text textRole="footnote" className="text-foreground-muted">
                    {gt("Resets {time}", { time: date(row.resetAt) })}
                  </Text>
                ) : null}
              </View>
            ))}
            {provider.credits ? (
              <Text textRole="footnote" className="tabular-nums">
                {gt("Balance: {amount} {unit}", {
                  amount: provider.credits.remaining.toLocaleString(locale, {
                    maximumFractionDigits: 4,
                  }),
                  unit: provider.credits.unit,
                })}
              </Text>
            ) : null}
          </View>
        ))
      )}
    </View>
  );
}
