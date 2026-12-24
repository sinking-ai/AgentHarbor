import "../../index.css";
import { RegistryContext } from "@effect/atom-react";
import { EnvironmentId, LocalUsageError } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import { Atom, AtomRegistry, AsyncResult } from "effect/reactivity";
import { GTProvider, getTranslationsSnapshot } from "gt-react";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { createLocalUsageViewAtoms } from "@t3tools/client-runtime/state/localUsageView";
import type { DailyUsage } from "@t3tools/contracts";
import { render } from "../../../test/render";
import { UsageDialog } from "./UsageDialog";

const activeView = vi.hoisted(() => ({
  current: null as ReturnType<typeof createLocalUsageViewAtoms> | null,
}));
vi.mock("./usageState", () => ({
  createUsageView: () => {
    if (!activeView.current) throw new Error("Missing usage fixture");
    return activeView.current;
  },
}));

const now = Date.parse("2026-11-30T08:00:00Z");
const local = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");
const offline = EnvironmentId.make("offline");
const agent = {
  agent: "codex",
  totalTokens: 22_000,
  totalCost: 0.09,
  inputTokens: 20_000,
  outputTokens: 2_000,
  cacheReadTokens: 0,
  cacheCreationTokens: 0,
  modelBreakdowns: [],
};
const snapshot: { readAt: number; days: readonly DailyUsage[] } = {
  readAt: now,
  days: [
    { period: "2026-11-29", totalTokens: 0, totalCost: 0, agents: [] },
    { period: "2026-11-30", totalTokens: 22_000, totalCost: 0.09, agents: [agent] },
  ],
};

type Scan = AsyncResult.AsyncResult<typeof snapshot, LocalUsageError>;

function fixture(initial: Scan = AsyncResult.success(snapshot), single = false) {
  const registry = AtomRegistry.make();
  const scan = Atom.make(initial);
  const query = vi.fn(() => Effect.die("The dialog must not check quotas"));
  const usage = {
    permissionAtom: () => Atom.make(true),
    cachedSnapshotAtom: () => Atom.make<typeof snapshot | null>(null),
    scanAtom: () => scan,
    quotas: {
      label: "server.providerQuotas",
      permissionAtom: () => Atom.make(true),
      requiredScopes: () => [],
      run: query,
    },
  };
  const hosts = [
    { environmentId: local, label: "MacBook Pro", connection: { phase: "connected" } },
    { environmentId: remote, label: "Linux workstation", connection: { phase: "connected" } },
    { environmentId: offline, label: "Offline environment", connection: { phase: "disconnected" } },
  ];
  const environments = Atom.make(single ? hosts.slice(0, 1) : hosts);
  const view = createLocalUsageViewAtoms(usage, environments);
  activeView.current = view;
  return { registry, view, scan, query, environments, [Symbol.dispose]: () => registry.dispose() };
}

it("adds connected environments, reports missing hosts and changes metrics", async () => {
  using state = fixture();
  const close = vi.fn();
  await page.viewport(1280, 1000);
  await using _screen = await render(
    <RegistryContext value={state.registry}>
      <GTProvider locale="en" translations={await getTranslationsSnapshot("en")}>
        <UsageDialog onClose={close} />
      </GTProvider>
    </RegistryContext>,
    { router: false },
  );
  await expect
    .element(page.getByText("Some environments are unavailable. Totals are partial."))
    .toBeVisible();
  expect(state.registry.get(state.view.summary).totals.totalTokens).toBe(44_000);
  await page.getByText("Daily report", { exact: true }).click();
  await expect.element(page.getByRole("cell", { name: "44,000" })).toBeVisible();
  await page.getByRole("button", { name: /API equivalent cost estimate/ }).click();
  expect(state.registry.get(state.view.metric)).toBe("cost");
  await page.getByRole("checkbox", { name: /Linux workstation/ }).click();
  expect(state.registry.get(state.view.summary).totals.totalTokens).toBe(22_000);
  await expect.element(page.getByRole("img").last()).toHaveAccessibleName(/\$0\.09/);
  await page.getByRole("button", { name: "Today" }).click();
  expect(state.registry.get(state.view.summary).periods.map((row) => row.key)).toEqual([
    "2026-11-30",
  ]);
  await expect.element(page.getByRole("img", { name: /^2026-/ })).not.toBeInTheDocument();
  expect(state.query).not.toHaveBeenCalled();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  expect(close).toHaveBeenCalledOnce();
});

it("renders a narrow layout without horizontal overflow", async () => {
  using state = fixture();
  await page.viewport(390, 844);
  await using _restore = { [Symbol.asyncDispose]: () => page.viewport(1280, 800) };
  await using _screen = await render(
    <RegistryContext value={state.registry}>
      <GTProvider locale="zh" translations={await getTranslationsSnapshot("zh")}>
        <div style={{ maxWidth: 896, margin: "auto", padding: 24 }}>
          <UsageDialog onClose={() => {}} />
        </div>
      </GTProvider>
    </RegistryContext>,
    { router: false },
  );
  await expect.element(page.getByText("已处理 Token")).toBeVisible();
  const bar = page.getByRole("img", { name: /4\.4万/ });
  const total = bar.getByText("4.4万", { exact: true }).element().getBoundingClientRect();
  const column = bar.element().getBoundingClientRect();
  expect(total.top).toBeGreaterThanOrEqual(column.top - 1);
  expect(total.bottom).toBeLessThan(column.bottom);
  expect(document.body.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
});

it("never calls a report unavailable while it loads, and offers a retry when it fails", async () => {
  using state = fixture(AsyncResult.initial(true), true);
  await using _screen = await render(
    <RegistryContext value={state.registry}>
      <GTProvider locale="en" translations={await getTranslationsSnapshot("en")}>
        <UsageDialog onClose={() => {}} />
      </GTProvider>
    </RegistryContext>,
    { router: false },
  );
  await expect.element(page.getByText("Updating…")).toBeVisible();
  expect(document.body.textContent).not.toMatch(/N\/A|Could not read usage/);
  await expect.element(page.getByRole("checkbox")).not.toBeInTheDocument();
  state.registry.set(
    state.scan,
    AsyncResult.fail(new LocalUsageError({ detail: "ccusage did not return a daily report." })),
  );
  await expect.element(page.getByText("Could not read usage")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  expect(state.registry.get(state.view.revision)).toBe(1);
});
