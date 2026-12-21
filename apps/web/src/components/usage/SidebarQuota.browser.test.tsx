import "../../index.css";
import {
  EnvironmentId,
  ProviderInstanceId,
  ProviderDriverKind,
  type ServerProvider,
} from "@t3tools/contracts";
import { GTProvider, getTranslationsSnapshot } from "gt-react";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import { SidebarMenu, SidebarProvider } from "../ui/sidebar";
import { SharedTooltipProvider } from "../ui/shared-tooltip";
import { SidebarQuota, SidebarQuotaSlot } from "./SidebarQuota";

async function desktopViewport() {
  const { innerWidth, innerHeight } = window;
  await page.viewport(1280, 800);
  return { [Symbol.asyncDispose]: () => page.viewport(innerWidth, innerHeight) };
}
const check = vi.hoisted(() => vi.fn());
vi.mock("../settings/useProviderSubscriptionUsage", () => ({
  useProviderSubscriptionUsage: ({ provider }: { provider: ServerProvider }) => ({
    usage: provider.subscriptionUsage,
    canManage: provider.instanceId !== "restricted",
    canTrigger: provider.instanceId !== "restricted" && !provider.subscriptionUsage?.cooldownUntil,
    pending: false,
    triggerCheck: () => check(provider.instanceId),
    cooldownSeconds: provider.subscriptionUsage?.cooldownUntil ? 10 : 0,
    requestError: null,
  }),
}));
const provider: ServerProvider = {
  instanceId: ProviderInstanceId.make("personal"),
  driver: ProviderDriverKind.make("codex"),
  displayName: "Codex",
  enabled: true,
  installed: true,
  version: "1.0.0",
  status: "ready",
  auth: { status: "authenticated" },
  checkedAt: "2026-12-01T00:00:00Z",
  models: [],
  slashCommands: [],
  skills: [],
  supportsSubscriptionUsageQuery: true,
};
const usage = {
  source: "session",
  checkedAt: "2026-12-01T00:00:00Z",
  windows: [
    { id: "a", label: "5h", kind: "session", usedPercent: 15 },
    { id: "b", label: "Weekly", kind: "weekly", usedPercent: 79, resetsAt: "2099-01-01T00:00:00Z" },
    {
      id: "c",
      label: "Expired",
      kind: "other",
      usedPercent: 100,
      resetsAt: "2000-01-01T00:00:00Z",
    },
  ],
} as const;
async function view(
  target: ServerProvider,
  open = true,
  others: ServerProvider[] = [],
  select = vi.fn(),
  limitedRunId: string | null = null,
  autoResume = false,
) {
  return (
    <GTProvider locale="zh" translations={await getTranslationsSnapshot("zh")}>
      <SharedTooltipProvider>
        <SidebarProvider defaultOpen={open}>
          <SidebarMenu className="flex-row">
            <SidebarQuotaSlot />
          </SidebarMenu>
          <SidebarQuota
            environmentId={EnvironmentId.make("local")}
            provider={target}
            providers={others}
            allowBackup={!limitedRunId}
            limitedRunId={limitedRunId}
            autoResume={autoResume}
            switchFor={() => ({ model: "demo", select })}
          />
        </SidebarProvider>
      </SharedTooltipProvider>
    </GTProvider>
  );
}
it("shows the limiting live window in the footer and exposes other windows on hover during cooldown", async () => {
  await using _viewport = await desktopViewport();
  check.mockClear();
  await using screen = await render(
    await view({
      ...provider,
      subscriptionUsage: { ...usage, cooldownUntil: "2099-01-01T00:00:00Z" },
    }),
    { router: false },
  );
  const button = page.getByRole("button", { name: /Codex.*每周.*剩余 21%/ });
  await expect.element(button).toHaveTextContent("21%");
  expect(screen.container.querySelector('[data-sidebar="menu"]')?.textContent).toContain("21%");
  await button.hover();
  await expect.element(page.getByText("剩余 85%")).toBeVisible();
  await expect.element(page.getByText(/重置/)).toBeVisible();
  expect(document.querySelector('[data-slot="tooltip-popup"]')?.textContent).not.toContain(
    "Expired",
  );
  expect(check).not.toHaveBeenCalled();
});
it("checks missing quota once, refreshes from the button and clears the previous instance on switch", async () => {
  await using _viewport = await desktopViewport();
  check.mockClear();
  await using screen = await render(await view(provider), { router: false });
  await screen.rerender(await view({ ...provider }));
  expect(check).toHaveBeenCalledExactlyOnceWith("personal");
  await screen.rerender(
    await view({
      ...provider,
      subscriptionUsage: {
        ...usage,
        windows: [{ id: "session", label: "5h", kind: "session", usedPercent: 100 }],
      },
    }),
  );
  const empty = page.getByRole("button", { name: /剩余 0%/ });
  await expect.element(empty).toHaveTextContent("0%");
  await empty.click();
  await page.getByRole("button", { name: "刷新" }).click();
  expect(check).toHaveBeenCalledTimes(2);
  await screen.rerender(
    await view({
      ...provider,
      instanceId: ProviderInstanceId.make("restricted"),
      subscriptionUsage: usage,
    }),
  );
  expect(screen.container.querySelector('[data-sidebar="menu"] button')).toBeNull();
  await screen.rerender(await view({ ...provider, supportsSubscriptionUsageQuery: false }));
  expect(screen.container.querySelector('[data-sidebar="menu"] button')).toBeNull();
  expect(check).toHaveBeenCalledTimes(2);
});

it("does not check collapsed sidebars or present a cached failure as live quota", async () => {
  await using _viewport = await desktopViewport();
  check.mockClear();
  await using screen = await render(await view(provider, false), { router: false });
  expect(screen.container.querySelector('[data-sidebar="menu"] button')).toBeNull();
  expect(check).not.toHaveBeenCalled();
  await screen.unmount();
  await using retry = await render(
    await view({
      ...provider,
      subscriptionUsage: {
        ...usage,
        unavailable: { reason: "rateLimited" },
      },
    }),
    { router: false },
  );
  expect(retry.container.querySelector('[data-sidebar="menu"]')?.textContent).toBe("不可用");
  await retry.rerender(
    await view({ ...provider, supportsSubscriptionUsageQuery: false, subscriptionUsage: usage }),
  );
  await expect.element(page.getByRole("button", { name: /剩余 21%/ })).toHaveTextContent("21%");
  expect(check).not.toHaveBeenCalled();
});
it("sorts accounts by tightest window without background reads, toggles display and selects explicitly", async () => {
  await using _viewport = await desktopViewport();
  check.mockClear();
  const select = vi.fn();
  const other = {
    ...provider,
    displayName: "Work",
    instanceId: ProviderInstanceId.make("work"),
    subscriptionUsage: { ...usage, windows: [{ ...usage.windows[0], usedPercent: 96 }] },
  };
  await using screen = await render(
    await view({ ...provider, subscriptionUsage: usage }, true, [other], select),
    { router: false },
  );
  await page.getByRole("button", { name: /剩余 21%/ }).click();
  await expect.element(page.getByText("4%", { exact: true })).toBeVisible();
  expect(document.querySelector('[data-slot="popover-popup"] section')?.textContent).toContain(
    "Work",
  );
  await page.getByRole("button", { name: "剩余", exact: true }).click();
  await expect.element(page.getByText("96%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "已用", exact: true }).click();
  expect(check).not.toHaveBeenCalled();
  expect(select).not.toHaveBeenCalled();
  await page.getByRole("button", { name: /用此账号的 demo/ }).click();
  expect(select).toHaveBeenCalledOnce();
  expect(screen.container.querySelector('[data-sidebar="menu"]')?.textContent).toContain("21%");
});

it.each([false, true])(
  "only switches once after an opted-in limit and respects scheduled recovery (%s)",
  async (autoResume) => {
    await using _viewport = await desktopViewport();
    const select = vi.fn();
    const active = { ...provider, subscriptionUsage: usage };
    const other = { ...provider, instanceId: ProviderInstanceId.make("backup") };
    await using screen = await render(await view(active, true, [other], select), { router: false });
    await page.getByRole("button", { name: /剩余 21%/ }).click();
    await page.getByRole("button", { name: "此会话触及额度时切换一次" }).click();
    await expect.element(page.getByRole("button", { name: "取消备用账号" })).toBeVisible();
    expect(select).not.toHaveBeenCalled();
    for (const run of ["limited", "limited", "other"]) {
      await screen.rerender(await view(active, true, [other], select, run, autoResume));
    }
    expect(select).toHaveBeenCalledTimes(autoResume ? 0 : 1);
  },
);
