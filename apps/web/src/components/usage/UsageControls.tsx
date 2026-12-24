import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { DAILY_WINDOWS, type DailyWindow } from "@t3tools/client-runtime/state/localUsageView";
import { T, useGT } from "gt-react";
import { useRelativeTimeState } from "../../hooks/useRelativeTimeState";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { RefreshIcon } from "../ui/refresh-icon";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import type { UsageView } from "./usageState";

function UpdatedAt({ readAt }: { readonly readAt: number }) {
  const gt = useGT();
  const updated = useRelativeTimeState(new Date(readAt).toISOString());
  return updated.status === "relative" ? gt("Updated {time}", { time: updated.label }) : null;
}

export function UsageControls({ view }: { readonly view: UsageView }) {
  const gt = useGT();
  const window = useAtomValue(view.window);
  const setWindow = useAtomSet(view.window);
  const refresh = useAtomSet(view.revision);
  const summary = useAtomValue(view.summary);
  const rows = useAtomValue(view.rows);
  const read = rows.flatMap((row) => (row.snapshot ? [row.snapshot.readAt] : []));
  const readAt = read.length ? Math.min(...read) : summary.previewAt;
  const labels: Record<DailyWindow, string> = {
    1: gt("Today"),
    7: gt("7 days"),
    30: gt("30 days"),
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToggleGroup
        aria-label={gt("Time range")}
        value={[String(window)]}
        onValueChange={([value]) => {
          const next = DAILY_WINDOWS.find((days) => String(days) === value);
          if (next) setWindow(next);
        }}
      >
        {DAILY_WINDOWS.map((days) => (
          <ToggleGroupItem key={days} value={String(days)}>
            {labels[days]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <span className="ms-auto text-xs text-muted-foreground" aria-live="polite">
        {summary.loading ? gt("Updating…") : readAt === null ? null : <UpdatedAt readAt={readAt} />}
      </span>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={gt("Refresh")}
        disabled={summary.loading || !summary.canRefresh}
        onClick={() => refresh((revision) => revision + 1)}
      >
        <RefreshIcon refreshing={summary.loading} />
      </Button>
    </div>
  );
}

export function useEnvironmentStates() {
  const gt = useGT();
  return {
    offline: gt("Offline"),
    denied: gt("No permission"),
    loading: gt("Reading local records…"),
    failed: gt("Could not read usage"),
    excluded: gt("Excluded"),
    ready: null,
  };
}

/** One host needs no choice, so its trouble shows in place of the numbers instead. */
export function UsageEnvironments({ view }: { readonly view: UsageView }) {
  const environments = useAtomValue(view.rows);
  const excluded = useAtomValue(view.excluded);
  const setExcluded = useAtomSet(view.excluded);
  const states = useEnvironmentStates();
  if (environments.length < 2) return null;
  return (
    <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <legend className="sr-only">
        <T>Environments</T>
      </legend>
      {environments.map((environment) => (
        <label key={environment.id} className="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={environment.selected}
            onCheckedChange={(checked) => {
              const next = new Set(excluded);
              if (checked) next.delete(environment.id);
              else next.add(environment.id);
              setExcluded(next);
            }}
          />
          <span className="min-w-0 wrap-anywhere">{environment.label}</span>
          {states[environment.state] ? (
            <span className="text-xs text-muted-foreground">{states[environment.state]}</span>
          ) : null}
        </label>
      ))}
    </fieldset>
  );
}
