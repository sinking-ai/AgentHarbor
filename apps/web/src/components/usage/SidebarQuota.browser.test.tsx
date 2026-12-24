import "../../index.css";
import {
  EnvironmentId,
  ProviderInstanceId,
  ProviderDriverKind,
  type ServerProvider,
} from "@t3tools/contracts";
import { GTProvider, getTranslationsSnapshot } from "gt-react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import { SidebarMenu, SidebarProvider } from "../ui/sidebar";
import { SharedTooltipProvider } from "../ui/shared-tooltip";
import { SidebarQuota, SidebarQuotaSlot } from "./SidebarQuota";
import { SidebarUsageButton } from "./SidebarUsageButton";

vi.mock("./UsageDialog", () => ({
  UsageDialog: ({ onClose }: { onClose: () => void }) => (
    <button onClick={onClose}>Close token usage</button>
  ),
}));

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
it("lists the current account first, flips used and remaining and selects explicitly", async () => {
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
  const [first, second] = document.querySelectorAll('[data-slot="popover-popup"] section');
  expect(first?.textContent).toContain("当前");
  expect(second?.textContent).toContain("Work");
  await page.getByRole("button", { name: "剩余。改为显示已用额度" }).click();
  await expect.element(page.getByText("96%", { exact: true })).toBeVisible();
  await page.getByText("96%", { exact: true }).click();
  expect(check).not.toHaveBeenCalled();
  expect(select).not.toHaveBeenCalled();
  await page.getByRole("button", { name: "切换到 Work" }).click();
  await page.getByRole("menuitem", { name: /用此账号的 demo/ }).click();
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
    await page.getByRole("button", { name: "切换到 Codex" }).click();
    const backup = page.getByRole("menuitemcheckbox", { name: "此会话触及额度时切换一次" });
    await backup.click();
    await expect.element(backup).toBeChecked();
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByText("备用", { exact: true })).toBeVisible();
    expect(select).not.toHaveBeenCalled();
    for (const run of ["limited", "limited", "other"]) {
      await screen.rerender(await view(active, true, [other], select, run, autoResume));
    }
    expect(select).toHaveBeenCalledTimes(autoResume ? 0 : 1);
  },
);

it("translates periods, keeps the scrollbar off the numbers and names twins by instance", async () => {
  await using _viewport = await desktopViewport();
  const account = (id: string, displayName: string): ServerProvider => ({
    ...provider,
    displayName,
    instanceId: ProviderInstanceId.make(id),
    auth: { status: "authenticated", label: "Claude Max Subscription" },
    subscriptionUsage: {
      ...usage,
      plan: "pro",
      windows: [
        { id: "a", label: "Gemini Models · 5h", kind: "session", usedPercent: 0 },
        {
          id: "b",
          label: "Claude and GPT models · Weekly",
          kind: "weekly",
          usedPercent: 100,
          resetsAt: "2099-01-01T00:00:00Z",
        },
        { id: "c", label: "Session (5h)", kind: "session", usedPercent: 85 },
      ],
      cooldownUntil: "2099-01-01T00:00:00Z",
    },
  });
  await using _screen = await render(
    await view(account("one", "Claude"), true, [
      account("two", "Claude"),
      account("three", "Codex"),
      account("four", "Antigravity"),
      account("five", "Grok"),
    ]),
    { router: false },
  );
  await page.getByRole("button", { name: /剩余 0%/ }).click();
  await expect
    .element(page.getByRole("meter", { name: "Gemini Models · 5 小时" }).first())
    .toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "10 秒后可再次检查" }).first())
    .toBeDisabled();
  const [one, two, three] = [
    ...document.querySelectorAll<HTMLElement>('[data-slot="popover-popup"] section'),
  ];
  expect(one?.textContent).toMatch(/^Claude当前oneMax/);
  expect(two?.textContent).toMatch(/^ClaudetwoMax/);
  expect(three?.textContent).toMatch(/^CodexClaude Max/);
  expect(three?.textContent).not.toContain("three");
  const list = one!.parentElement!;
  expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
  expect(list.scrollWidth).toBe(list.clientWidth);
  for (const row of list.querySelectorAll<HTMLElement>("section"))
    expect(row.scrollWidth).toBe(row.clientWidth);
  expect(list.offsetWidth - one!.offsetWidth).toBeGreaterThanOrEqual(8);
});

it("keeps one usage entry: the chart icon only stands in when there is no quota", async () => {
  await using _viewport = await desktopViewport();
  const footer = async (target: ServerProvider) => (
    <GTProvider locale="zh" translations={await getTranslationsSnapshot("zh")}>
      <SharedTooltipProvider>
        <SidebarProvider defaultOpen>
          <SidebarMenu className="flex-row">
            <SidebarQuotaSlot />
            <SidebarUsageButton />
          </SidebarMenu>
          <SidebarQuota environmentId={EnvironmentId.make("local")} provider={target} />
        </SidebarProvider>
      </SharedTooltipProvider>
    </GTProvider>
  );
  await using screen = await render(await footer({ ...provider, subscriptionUsage: usage }), {
    router: false,
  });
  const icon = page.getByRole("button", { name: "用量", exact: true });
  await expect.element(page.getByRole("button", { name: /剩余 21%/ })).toBeVisible();
  await expect.element(icon).not.toBeInTheDocument();
  await page.getByRole("button", { name: /剩余 21%/ }).click();
  await page.getByRole("button", { name: "Token 用量和费用" }).click();
  await expect.element(page.getByText("Close token usage")).toBeInTheDocument();
  await screen.rerender(await footer({ ...provider, enabled: false }));
  await page.getByText("Close token usage").click();
  await expect.element(icon).toBeVisible();
});

it("marks an even pace and warns only about a quota that runs out early", async () => {
  await using _viewport = await desktopViewport();
  const now = Date.parse("2026-12-24T12:00:00.000Z");
  using _clock = { [Symbol.dispose]: () => void vi.useRealTimers() };
  vi.setSystemTime(now);
  const row = (id: string, usedPercent: number) => ({
    id,
    label: id,
    kind: "session" as const,
    usedPercent,
    windowDurationMins: 300,
    resetsAt: new Date(now + 3 * 3_600_000).toISOString(),
  });
  await using _screen = await render(
    await view({
      ...provider,
      subscriptionUsage: {
        source: "session",
        checkedAt: new Date(now).toISOString(),
        windows: [row("fast", 70), row("steady", 20)],
      },
    }),
    { router: false },
  );
  await page.getByRole("button", { name: /剩余 30%/ }).click();
  await expect.element(page.getByText(/照这个速度，52 ?分钟后用完/)).toBeVisible();
  expect(document.querySelectorAll('[data-slot="quota-pace"]')).toHaveLength(2);
  expect(document.body.textContent?.match(/照这个速度/g)).toHaveLength(1);
});
