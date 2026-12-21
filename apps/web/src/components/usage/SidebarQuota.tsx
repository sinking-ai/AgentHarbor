import { useQuotaWindowLabel } from "./quotaWindowLabel";
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import {
  canQueryProviderSubscriptionUsage,
  formatSubscriptionUsageResetTime,
  subscriptionUsageTone,
} from "@t3tools/client-runtime/state/subscription-usage";
import type { EnvironmentId, ServerProvider } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import * as Schema from "effect/Schema";
import { useGT, useLocale } from "gt-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useProviderSubscriptionUsage } from "../settings/useProviderSubscriptionUsage";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { SidebarMenuButton, SidebarMenuItem, useSidebarVisibility } from "../ui/sidebar";
import { Popover, PopoverTrigger, PopoverPopup, PopoverTitle } from "../ui/popover";
import { Button } from "../ui/button";

const quotaSlot = Atom.make<HTMLLIElement | null>(null);
export function SidebarQuotaSlot() {
  const attach = useAtomSet(quotaSlot);
  const visible = useSidebarVisibility();
  return visible ? (
    <SidebarMenuItem
      ref={attach}
      className="w-12 shrink-0 empty:hidden @max-[14.5rem]/footer:w-10"
    />
  ) : null;
}

type SwitchOption = { readonly model: string; readonly select: () => void };
interface QuotaTarget {
  readonly environmentId: EnvironmentId;
  readonly provider: ServerProvider;
  readonly providers?: readonly ServerProvider[];
  readonly allowBackup?: boolean;
  readonly limitedRunId?: string | null;
  readonly autoResume?: boolean;
  readonly switchFor?: (provider: ServerProvider) => SwitchOption | null;
}

function eligible(p: ServerProvider) {
  return (
    p.enabled &&
    p.installed &&
    p.auth.status !== "unauthenticated" &&
    (canQueryProviderSubscriptionUsage(p) || Boolean(p.subscriptionUsage?.windows.length))
  );
}

function currentWindows(p: ServerProvider, now: number) {
  const usage = p.subscriptionUsage;
  if (!usage || usage.unavailable) return [];
  return usage.windows
    .filter((w) => !w.resetsAt || Date.parse(w.resetsAt) > now)
    .sort((a, b) => b.usedPercent - a.usedPercent);
}

function meterColor(used: number, status?: "normal" | "warning" | "critical") {
  const tone = subscriptionUsageTone(used, status);
  return tone === "error"
    ? "block h-full bg-error"
    : tone === "warning"
      ? "block h-full bg-warning"
      : "block h-full bg-success";
}

function percent(used: number, showUsed: boolean, locale: string) {
  return ((showUsed ? used : 100 - used) / 100).toLocaleString(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
}

export function SidebarQuota(props: QuotaTarget) {
  const slot = useAtomValue(quotaSlot);
  if (!slot || (!eligible(props.provider) && !props.providers?.some(eligible))) return null;
  return createPortal(
    <QuotaButton
      key={JSON.stringify([props.environmentId, props.provider.instanceId])}
      {...props}
    />,
    slot,
  );
}

type Check = ReturnType<typeof useProviderSubscriptionUsage>;
interface RowProps {
  readonly provider: ServerProvider;
  readonly now: number;
  readonly showUsed: boolean;
  readonly current: boolean;
  readonly pick: SwitchOption | null;
  readonly close: () => void;
  readonly backup: boolean;
  readonly setBackup: (() => void) | null;
}

function OtherAccount({
  environmentId,
  ...props
}: RowProps & { readonly environmentId: EnvironmentId }) {
  const check = useProviderSubscriptionUsage({ environmentId, provider: props.provider });
  return check.canManage ? <AccountRow {...props} check={check} /> : null;
}

function AccountRow({
  provider,
  check,
  now,
  showUsed,
  current,
  pick,
  close,
  backup,
  setBackup,
}: RowProps & { readonly check: Check }) {
  const gt = useGT();
  const locale = useLocale();
  const windowLabel = useQuotaWindowLabel();
  const { usage, canTrigger, triggerCheck, pending, cooldownSeconds, requestError } = check;
  const windows = requestError ? [] : currentWindows(provider, now);
  const name = provider.displayName ?? provider.driver;
  return (
    <section className="grid gap-2 border-t py-3 text-xs">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">
            {name}{" "}
            {current ? <span className="text-info-foreground">· {gt("Current")}</span> : null}
          </div>
          <div className="truncate text-muted-foreground">
            {[provider.instanceId, usage?.plan].filter(Boolean).join(" · ")}
          </div>
        </div>
        {canQueryProviderSubscriptionUsage(provider) ? (
          <Button
            size="sm"
            variant="outline"
            disabled={!canTrigger}
            onClick={() => void triggerCheck()}
          >
            {pending
              ? gt("Checking...")
              : cooldownSeconds > 0
                ? gt("Check again in {seconds}s", { seconds: cooldownSeconds })
                : gt("Refresh")}
          </Button>
        ) : null}
      </div>
      {windows.map((row) => {
        const reset = row.resetsAt && formatSubscriptionUsageResetTime(row.resetsAt, locale, now);
        return (
          <div key={row.id} className="grid gap-1">
            <div className="flex justify-between gap-2">
              <span>{windowLabel(row.label)}</span>
              <strong className="tabular-nums">{percent(row.usedPercent, showUsed, locale)}</strong>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted-foreground/15">
              <span
                className={meterColor(row.usedPercent, row.status)}
                style={{ width: (showUsed ? row.usedPercent : 100 - row.usedPercent) + "%" }}
              />
            </div>
            {reset ? (
              <span className="text-muted-foreground">{gt("Resets {time}", { time: reset })}</span>
            ) : null}
          </div>
        );
      })}
      {!usage?.unavailable && !requestError && usage?.extra ? (
        <div>
          {usage.extra.label} · {usage.extra.detail}
        </div>
      ) : null}
      {!pending && !windows.length && (!usage?.extra || requestError || usage.unavailable) ? (
        <span className="text-muted-foreground">
          {requestError || usage ? gt("Quota unavailable") : gt("Not checked yet")}
        </span>
      ) : null}
      {usage && !usage.unavailable && !requestError ? (
        <span className="text-muted-foreground">
          {gt("As of {time}", {
            time: new Date(usage.checkedAt).toLocaleString(locale, {
              dateStyle: "short",
              timeStyle: "short",
            }),
          })}
        </span>
      ) : null}
      {pick ? (
        <Button
          variant="outline"
          size="sm"
          disabled={windows[0]?.usedPercent === 100}
          onClick={() => {
            close();
            pick.select();
          }}
        >
          {gt("Use {model} on this account", { model: pick.model })}
        </Button>
      ) : null}
      {setBackup ? (
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={backup}
          disabled={!backup && windows[0]?.usedPercent === 100}
          onClick={setBackup}
        >
          {backup ? gt("Remove backup") : gt("Switch once if this chat hits a limit")}
        </Button>
      ) : null}
    </section>
  );
}

function QuotaButton({
  environmentId,
  provider,
  providers = [],
  switchFor,
  allowBackup,
  limitedRunId,
  autoResume,
}: QuotaTarget) {
  const gt = useGT();
  const locale = useLocale();
  const windowLabel = useQuotaWindowLabel();
  const now = Date.parse(useNowMinute() + ":00.000Z");
  const [open, setOpen] = useState(false);
  const [backup, setBackup] = useState<{ id: string; model: string } | null>(null);
  const handled = useRef<string | null>(null);
  const [showUsed, setShowUsed] = useLocalStorage("agentharbor:quota-used", false, Schema.Boolean);
  const check = useProviderSubscriptionUsage({ environmentId, provider });
  const { usage, canManage, canTrigger, pending, triggerCheck, requestError } = check;
  const windows = currentWindows(provider, now);
  const expired = Boolean(!usage?.unavailable && usage?.windows.length && !windows.length);
  const requested = useRef(false);
  const supported = eligible(provider);
  const canRead = supported && canQueryProviderSubscriptionUsage(provider) && canTrigger;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fetch only missing limits for the visible account, never poll the roster
  useEffect(() => {
    if (
      !canRead ||
      requested.current ||
      provider.auth.status !== "authenticated" ||
      (usage && !expired)
    )
      return;
    requested.current = true;
    void triggerCheck();
  }, [canRead, provider.auth.status, usage, expired, triggerCheck]);
  const other = providers.filter((p) => p.instanceId !== provider.instanceId && eligible(p));
  // The preference lives only in this visible chat. Never replay a failed turn or change the global default.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- respond once to a server-confirmed usage limit by picking the requested instance
  useEffect(() => {
    if (!backup || !limitedRunId || handled.current === limitedRunId) return;
    handled.current = limitedRunId;
    setBackup(null);
    if (!canManage || autoResume || !supported) return;
    const target = other.find(
      (p) => p.instanceId === backup.id && p.auth.status === "authenticated",
    );
    if (
      !target ||
      target.subscriptionUsage?.unavailable ||
      currentWindows(target, now)[0]?.usedPercent === 100
    )
      return;
    const pick = switchFor?.(target);
    if (pick?.model === backup.model) pick.select();
  }, [limitedRunId, backup, canManage, autoResume, supported, other, now, switchFor, handled]);
  if (
    !canManage ||
    (!other.length && !canQueryProviderSubscriptionUsage(provider) && !windows.length)
  )
    return null;
  const limiting = supported && !requestError ? windows[0] : undefined;
  const name = provider.displayName ?? provider.driver;
  const format = (used: number) => percent(used, showUsed, locale);
  const label = (used: number) =>
    showUsed
      ? gt("{percent}% used", { percent: used })
      : gt("{percent} remaining", { percent: format(used) });
  const title = gt("Provider quotas");
  const summary = limiting
    ? [name, windowLabel(limiting.label), label(limiting.usedPercent), title].join(" · ")
    : title;
  const rows = [...(supported ? [provider] : []), ...other].sort(
    (a, b) =>
      (currentWindows(b, now)[0]?.usedPercent ?? -1) -
      (currentWindows(a, now)[0]?.usedPercent ?? -1),
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <SharedTooltipTrigger
        disabled={open}
        label={
          <div className="grid gap-1 text-xs">
            <strong>{name}</strong>
            {supported &&
              !requestError &&
              windows.map((row) => {
                const time =
                  row.resetsAt && formatSubscriptionUsageResetTime(row.resetsAt, locale, now);
                return (
                  <div key={row.id}>
                    <div className="flex justify-between gap-3 tabular-nums">
                      <span>{windowLabel(row.label)}</span>
                      <span>{label(row.usedPercent)}</span>
                    </div>
                    {time ? (
                      <div className="opacity-75">{gt("Resets {time}", { time })}</div>
                    ) : null}
                  </div>
                );
              })}
            {!limiting ? (
              <span>{pending ? gt("Checking...") : gt("Quota unavailable")}</span>
            ) : null}
            <span>
              {title}
              {other.length ? " · +" + other.length : ""}
            </span>
          </div>
        }
        render={
          <PopoverTrigger
            render={
              <SidebarMenuButton
                size="icon"
                className="w-full"
                aria-label={summary}
                aria-busy={pending}
              />
            }
          >
            <span className="grid w-10 gap-0.5 text-center text-xs tabular-nums">
              <span>
                {limiting
                  ? format(limiting.usedPercent)
                  : pending
                    ? "…"
                    : !supported
                      ? "+" + other.length
                      : gt("N/A")}
              </span>
              {limiting ? (
                <span className="h-1 overflow-hidden rounded-full bg-sidebar-muted-foreground/20">
                  <span
                    className={meterColor(limiting.usedPercent, limiting.status)}
                    style={{
                      width: (showUsed ? limiting.usedPercent : 100 - limiting.usedPercent) + "%",
                    }}
                  />
                </span>
              ) : null}
            </span>
          </PopoverTrigger>
        }
      />
      <PopoverPopup width="md" side="top" align="start" padding="compact">
        <div className="flex items-center justify-between gap-1 pb-2">
          <PopoverTitle>{title}</PopoverTitle>
          <Button
            size="sm"
            variant="outline"
            aria-pressed={showUsed}
            onClick={() => setShowUsed((v) => !v)}
          >
            {showUsed ? gt("Used") : gt("Remaining")}
          </Button>
        </div>
        <div className="max-h-[min(62dvh,32rem)] overflow-y-auto">
          {rows.map((p) => {
            const current = p.instanceId === provider.instanceId;
            const pick = open && !current ? (switchFor?.(p) ?? null) : null;
            const selected = backup?.id === p.instanceId;
            const props = {
              provider: p,
              current,
              showUsed,
              now,
              pick,
              close: () => setOpen(false),
              backup: selected,
              setBackup: selected
                ? () => setBackup(null)
                : allowBackup && supported && pick
                  ? () => setBackup({ id: p.instanceId, model: pick.model })
                  : null,
            };
            return current ? (
              <AccountRow key={p.instanceId} {...props} check={check} />
            ) : (
              <OtherAccount key={p.instanceId} {...props} environmentId={environmentId} />
            );
          })}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
