import { canQueryProviderSubscriptionUsage } from "@t3tools/client-runtime/state/subscription-usage";
import type { EnvironmentId, ServerProvider } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { EllipsisIcon } from "lucide-react";

import { useRelativeTimeState } from "../../hooks/useRelativeTimeState";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { useProviderSubscriptionUsage } from "../settings/useProviderSubscriptionUsage";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Menu, MenuCheckboxItem, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { RefreshIcon } from "../ui/refresh-icon";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { QuotaWindowRow } from "./QuotaWindowRow";

const HOUR_MS = 3_600_000;

export type SwitchOption = { readonly model: string; readonly select: () => void };
export type QuotaCheck = ReturnType<typeof useProviderSubscriptionUsage>;

export interface QuotaAccountProps {
  readonly provider: ServerProvider;
  readonly now: number;
  readonly showUsed: boolean;
  readonly toggleUsed: () => void;
  readonly current: boolean;
  /** Another account here has the same name, so the instance id tells them apart. */
  readonly ambiguous: boolean;
  readonly pick: SwitchOption | null;
  readonly close: () => void;
  readonly backup: boolean;
  readonly setBackup: ((on: boolean) => void) | null;
}

export const accountName = (p: ServerProvider) => p.displayName ?? p.driver;

export function currentWindows(p: ServerProvider, now: number) {
  const usage = p.subscriptionUsage;
  if (!usage || usage.unavailable) return [];
  return usage.windows
    .filter((w) => !w.resetsAt || Date.parse(w.resetsAt) > now)
    .sort((a, b) => b.usedPercent - a.usedPercent);
}

/** The plan alone: "Claude Pro Subscription" on the account named Claude is "Pro". */
function membership(p: ServerProvider): string | undefined {
  const label = p.auth.label;
  const plan = label?.endsWith(" Subscription")
    ? label.slice(0, -" Subscription".length)
    : p.subscriptionUsage?.plan;
  const name = accountName(p) + " ";
  return plan?.startsWith(name) ? plan.slice(name.length) : plan;
}

export function OtherQuotaAccount({
  environmentId,
  ...props
}: QuotaAccountProps & { readonly environmentId: EnvironmentId }) {
  const check = useProviderSubscriptionUsage({ environmentId, provider: props.provider });
  return check.canManage ? <QuotaAccount {...props} check={check} /> : null;
}

export function QuotaAccount(props: QuotaAccountProps & { readonly check: QuotaCheck }) {
  const { provider, check, now, current, ambiguous, backup } = props;
  const gt = useGT();
  const { usage, pending, requestError } = check;
  const windows = requestError ? [] : currentWindows(provider, now);
  const live = usage && !usage.unavailable && !requestError ? usage : null;
  const plan = membership(provider);
  return (
    <section className="grid grid-cols-1 gap-1.5 rounded-lg bg-foreground/5 p-2 text-xs">
      <div className="flex items-center gap-1.5">
        <ProviderInstanceIcon
          driverKind={provider.driver}
          displayName={accountName(provider)}
          accentColor={provider.accentColor}
          acpRegistryIconUrl={provider.iconUrl}
          size="compact"
          className="size-4"
        />
        <span className="max-w-32 shrink-0 truncate font-medium">{accountName(provider)}</span>
        {current ? <span className="shrink-0 text-info-foreground">{gt("Current")}</span> : null}
        {backup ? (
          <span className="shrink-0 text-info-foreground">
            {gt("Backup", { $context: "account to switch to when a limit is hit" })}
          </span>
        ) : null}
        <span className="min-w-0 truncate text-muted-foreground">
          {ambiguous ? provider.instanceId : null}
        </span>
        <span className="ms-auto flex shrink-0 items-center gap-1">
          {plan ? (
            <Badge size="sm" variant="outline">
              {plan}
            </Badge>
          ) : null}
          {canQueryProviderSubscriptionUsage(provider) ? (
            <RefreshButton check={check} checkedAt={live?.checkedAt ?? null} />
          ) : null}
          <SwitchMenu {...props} exhausted={windows[0]?.usedPercent === 100} />
        </span>
      </div>
      {windows.map((row) => (
        <QuotaWindowRow
          key={row.id}
          row={row}
          checkedAt={usage?.checkedAt ?? provider.checkedAt}
          now={now}
          showUsed={props.showUsed}
          toggleUsed={props.toggleUsed}
        />
      ))}
      {live?.extra ? (
        <div className="flex justify-between gap-3">
          <span>{live.extra.label}</span>
          <span className="font-medium tabular-nums">{live.extra.detail}</span>
        </div>
      ) : null}
      {!pending && !windows.length && !live?.extra ? (
        <span className="text-muted-foreground">
          {requestError || usage ? gt("Quota unavailable") : gt("Not checked yet")}
        </span>
      ) : null}
      {live && now - Date.parse(live.checkedAt) > HOUR_MS ? (
        <UpdatedAt checkedAt={live.checkedAt} />
      ) : null}
    </section>
  );
}

function UpdatedAt({ checkedAt }: { checkedAt: string }) {
  const gt = useGT();
  const checked = useRelativeTimeState(checkedAt);
  return checked.status === "relative" ? (
    <span className="text-2xs text-muted-foreground">
      {gt("Updated {time}", { time: checked.label })}
    </span>
  ) : null;
}

function RefreshButton({ check, checkedAt }: { check: QuotaCheck; checkedAt: string | null }) {
  const gt = useGT();
  const { canTrigger, triggerCheck, pending, cooldownSeconds } = check;
  const checked = useRelativeTimeState(checkedAt);
  const label = pending
    ? gt("Checking...")
    : cooldownSeconds > 0
      ? gt("Check again in {seconds}s", { seconds: cooldownSeconds })
      : gt("Refresh");
  const updated =
    checked.status === "relative" ? gt("Updated {time}", { time: checked.label }) : null;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="flex" />}>
        <Button
          size="icon-micro"
          variant="ghost-muted"
          disabled={!canTrigger}
          aria-label={label}
          onClick={() => void triggerCheck()}
        >
          <RefreshIcon refreshing={pending} />
        </Button>
      </TooltipTrigger>
      <TooltipPopup>{[label, updated].filter(Boolean).join(" · ")}</TooltipPopup>
    </Tooltip>
  );
}

function SwitchMenu({
  provider,
  pick,
  close,
  backup,
  setBackup,
  exhausted,
}: QuotaAccountProps & { readonly exhausted: boolean }) {
  const gt = useGT();
  if (!pick && !setBackup) return null;
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            size="icon-micro"
            variant="ghost-muted"
            aria-label={gt("Switch to {account}", { account: accountName(provider) })}
          />
        }
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup align="end">
        {pick ? (
          <MenuItem
            disabled={exhausted}
            onClick={() => {
              close();
              pick.select();
            }}
          >
            {gt("Use {model} on this account", { model: pick.model })}
          </MenuItem>
        ) : null}
        {setBackup ? (
          <MenuCheckboxItem
            variant="switch"
            checked={backup}
            disabled={!backup && exhausted}
            onCheckedChange={setBackup}
          >
            {gt("Switch once if this chat hits a limit")}
          </MenuCheckboxItem>
        ) : null}
      </MenuPopup>
    </Menu>
  );
}
