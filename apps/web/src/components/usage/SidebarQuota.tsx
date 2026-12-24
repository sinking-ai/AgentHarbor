import { useQuotaWindowLabel } from "./quotaWindowLabel";
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import {
  canQueryProviderSubscriptionUsage,
  formatSubscriptionUsageResetTime,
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
import { ArrowLeftRightIcon, ChartNoAxesColumnIcon } from "lucide-react";
import { Button } from "../ui/button";
import { usageDialogOpen } from "./SidebarUsageButton";
import {
  accountName,
  currentWindows,
  OtherQuotaAccount,
  QuotaAccount,
  type SwitchOption,
} from "./QuotaAccount";
import { QuotaMeterFill, quotaPercent } from "./QuotaWindowRow";

const quotaSlot = Atom.make<HTMLLIElement | null>(null);
export function SidebarQuotaSlot() {
  const attach = useAtomSet(quotaSlot);
  const visible = useSidebarVisibility();
  return visible ? (
    <SidebarMenuItem
      ref={attach}
      className="peer/quota w-12 shrink-0 empty:hidden @max-[14.5rem]/footer:w-10"
    />
  ) : null;
}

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
  const openUsage = useAtomSet(usageDialogOpen);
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
  const toggleUsed = () => setShowUsed((used) => !used);
  const name = accountName(provider);
  const format = (used: number) => quotaPercent(used, showUsed, locale);
  const label = (used: number) =>
    showUsed
      ? gt("{percent}% used", { percent: used })
      : gt("{percent} remaining", { percent: format(used) });
  const title = gt("Usage");
  const summary = limiting
    ? [name, windowLabel(limiting.label), label(limiting.usedPercent), title].join(" · ")
    : title;
  const rows = [
    ...(supported ? [provider] : []),
    ...other.toSorted(
      (a, b) =>
        (currentWindows(b, now)[0]?.usedPercent ?? -1) -
        (currentWindows(a, now)[0]?.usedPercent ?? -1),
    ),
  ];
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
                  <QuotaMeterFill row={limiting} showUsed={showUsed} />
                </span>
              ) : null}
            </span>
          </PopoverTrigger>
        }
      />
      <PopoverPopup width="lg" side="top" align="start" padding="compact">
        <div className="flex items-center justify-between gap-2 pb-2">
          <PopoverTitle>{title}</PopoverTitle>
          <div className="flex items-center gap-1">
            <Button
              size="micro"
              variant="ghost-muted"
              aria-label={
                showUsed ? gt("Used. Show remaining quota") : gt("Remaining. Show used quota")
              }
              onClick={toggleUsed}
            >
              <ArrowLeftRightIcon />
              {showUsed ? gt("Used") : gt("Remaining")}
            </Button>
            <span aria-hidden className="min-w-21 text-end text-2xs text-muted-foreground">
              {gt("Until reset")}
            </span>
          </div>
        </div>
        <div className="-mx-3 grid max-h-[min(62dvh,32rem)] grid-cols-1 content-start gap-1.5 overflow-y-auto px-1">
          {rows.map((p) => {
            const current = p.instanceId === provider.instanceId;
            const pick = open && !current ? (switchFor?.(p) ?? null) : null;
            const selected = backup?.id === p.instanceId;
            const props = {
              provider: p,
              current,
              ambiguous: rows.some(
                (o) => o.instanceId !== p.instanceId && accountName(o) === accountName(p),
              ),
              showUsed,
              toggleUsed,
              now,
              pick,
              close: () => setOpen(false),
              backup: selected,
              setBackup:
                selected || (allowBackup && supported && pick)
                  ? (on: boolean) =>
                      setBackup(on && pick ? { id: p.instanceId, model: pick.model } : null)
                  : null,
            };
            return current ? (
              <QuotaAccount key={p.instanceId} {...props} check={check} />
            ) : (
              <OtherQuotaAccount key={p.instanceId} {...props} environmentId={environmentId} />
            );
          })}
        </div>
        <div className="mt-1.5 grid border-t pt-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setOpen(false);
              openUsage(true);
            }}
          >
            <ChartNoAxesColumnIcon />
            {gt("Token usage and cost")}
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
