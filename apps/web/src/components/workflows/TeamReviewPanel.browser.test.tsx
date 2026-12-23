import {
  DEFAULT_SERVER_SETTINGS,
  EnvironmentId,
  ProjectId,
  ProviderInstanceId,
  type TeamReviewInput,
} from "@t3tools/contracts";
import * as Cause from "effect/Cause";
import { Atom } from "effect/reactivity";
import { GTProvider, getTranslationsSnapshot } from "gt-react";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import "../../index.css";
import { render } from "../../../test/render";
import { SidebarProvider } from "../ui/sidebar";
import { AgentActivity } from "../sidebar/AgentActivity";
import { TeamStages } from "./TeamStages";
import { TeamReviewButton } from "./TeamReviewPanel";

const host = EnvironmentId.make("host-a");
const project = ProjectId.make("repo");
const permitted = Atom.make(true);
const restricted = Atom.make(false);
const state = vi.hoisted(() => ({
  start: vi.fn(),
  enabled: true,
  allowed: true,
  hasDefault: true,
  shell: null as { hasPendingApprovals: boolean; hasPendingUserInput: boolean } | null,
}));
vi.mock(import("../../providerInstances"), async (original) => ({
  ...(await original()),
  providerInstanceEntriesFor: (() => [{ instanceId: "local", enabled: true }]) as never,
}));
vi.mock("../ChatMarkdown", () => ({
  default: ({ text }: { readonly text: string }) => <div>{text}</div>,
}));
vi.mock("../chat/ProviderModelPicker", () => ({
  ProviderModelPicker: ({
    triggerAriaLabel,
    onInstanceModelChange,
  }: {
    triggerAriaLabel: string;
    onInstanceModelChange: (id: string, model: string) => void;
  }) => (
    <button type="button" onClick={() => onInstanceModelChange("tester", "other-model")}>
      {triggerAriaLabel}
    </button>
  ),
}));
vi.mock(import("../../state/environments"), async (original) => ({
  ...(await original()),
  useConnectedEnvironmentIds: () => [host],
  usePrimaryEnvironmentId: () => host,
  useEnvironments: (() => ({
    environments: [{ environmentId: host, label: "Studio Mac" }],
  })) as never,
}));
vi.mock(import("../../state/entities"), async (original) => ({
  ...(await original()),
  useQuietThreadShell: ((ref: unknown) => (ref === null ? null : state.shell)) as never,
  useServerConfigs: (() =>
    new Map([
      [
        host,
        {
          settings: {
            ...DEFAULT_SERVER_SETTINGS,
            workflowsEnabled: state.enabled,
            defaultModelSelection: state.hasDefault
              ? {
                  instanceId: ProviderInstanceId.make("local"),
                  model: "demo-model",
                }
              : null,
          },
        },
      ],
    ])) as never,
  useProjects: (() => [
    { id: project, title: "Demo", workspaceRoot: "/work/demo", environmentId: host },
  ]) as never,
}));
vi.mock(import("../../state/server"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    serverEnvironment: {
      ...actual.serverEnvironment,
      startTeamReview: {
        ...actual.serverEnvironment.startTeamReview,
        permissionAtom: () => (state.allowed ? permitted : restricted),
      },
      updateSettings: {
        ...actual.serverEnvironment.updateSettings,
        permissionAtom: () => (state.allowed ? permitted : restricted),
      },
      workflowsLive: (() => null) as never,
    },
  };
});
vi.mock(import("../../state/query"), async (original) => ({
  ...(await original()),
  useEnvironmentQuery: (() => ({ data: { runs: [], questions: [] } })) as never,
}));
vi.mock(import("../../state/use-atom-command"), async (original) => ({
  ...(await original()),
  useAtomCommand: (() => state.start) as never,
}));

it("opens team mode from activity, retries with the same request and navigates to its host", async () => {
  state.hasDefault = true;
  state.enabled = true;
  state.allowed = true;
  state.start
    .mockReset()
    .mockResolvedValueOnce({ _tag: "Failure", cause: Cause.fail(new Error("Lost response")) })
    .mockResolvedValueOnce({ _tag: "Success", value: { runId: "review-42" } });
  await using screen = await render(
    <GTProvider locale="en" translations={await getTranslationsSnapshot("en")}>
      <SidebarProvider>
        <AgentActivity threads={[]} hosts={new Map()} projects={new Map()} onSelect={vi.fn()} />
      </SidebarProvider>
    </GTProvider>,
  );
  await page.getByRole("button", { name: "Agent activity" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Team mode" }).click();
  const start = page.getByRole("button", { name: "Start team review" });
  await expect.element(start).toBeDisabled();
  await page.getByRole("textbox", { name: "Review scope" }).fill("  Check retries  ");
  await page.getByRole("textbox", { name: "Git revision" }).fill("--all");
  await expect.element(start).toBeDisabled();
  await page.getByRole("textbox", { name: "Git revision" }).fill("HEAD");
  await page.getByText("Assign models").click();
  await page.getByRole("button", { name: "Test coverage" }).click();
  await start.click();
  await expect.element(page.getByRole("alert")).toHaveTextContent("Lost response");
  await start.click();
  expect(state.start).toHaveBeenCalledTimes(2);
  const first = state.start.mock.calls[0]![0] as {
    environmentId: EnvironmentId;
    input: TeamReviewInput;
  };
  expect(first).toMatchObject({
    environmentId: host,
    input: {
      baseRef: "HEAD",
      project,
      task: "Check retries",
      tester: { instanceId: "tester", model: "other-model" },
      template: expect.stringContaining("team-review"),
    },
  });
  expect(state.start.mock.calls[1]![0]).toEqual(first);
  await expect
    .poll(() => screen.router?.state.location.search)
    .toMatchObject({ env: host, run: "review-42" });
});

it("explains missing permission and disabled workflows without launching", async () => {
  state.enabled = true;
  state.allowed = false;
  state.start.mockReset();
  await using screen = await render(<TeamReviewButton environmentId={host} />);
  await screen.getByRole("button", { name: "Team review" }).click();
  await expect
    .element(page.getByText("Starting a review requires terminal and agent access."))
    .toBeVisible();
  state.enabled = false;
  await screen.rerender(<TeamReviewButton environmentId={host} />);
  await expect
    .element(page.getByText("You need permission to change this host's settings."))
    .toBeVisible();
  expect(state.start).not.toHaveBeenCalled();
});

it("turns on team mode from the dialog and reports a failed attempt", async () => {
  state.enabled = false;
  state.allowed = true;
  state.start
    .mockReset()
    .mockResolvedValueOnce({ _tag: "Failure", cause: Cause.fail(new Error("Settings locked")) })
    .mockResolvedValueOnce({ _tag: "Success", value: {} });
  await using screen = await render(<TeamReviewButton environmentId={host} />);
  await screen.getByRole("button", { name: "Team review" }).click();
  const enable = page.getByRole("button", { name: "Turn on team mode" });
  await enable.click();
  await expect.element(page.getByRole("alert")).toHaveTextContent("Settings locked");
  await enable.click();
  await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  expect(state.start).toHaveBeenCalledTimes(2);
  expect(state.start).toHaveBeenLastCalledWith({
    environmentId: host,
    input: { patch: { workflowsEnabled: true } },
  });
  state.enabled = true;
  await screen.rerender(<TeamReviewButton environmentId={host} />);
  await expect.element(page.getByRole("button", { name: "Start team review" })).toBeVisible();
});

const at = "2026-01-01T00:00:00.000Z";
const step = {
  kind: "agent",
  status: "completed",
  attempts: 1,
  detail: null,
  threadId: "child",
  environmentId: "host-b",
  result: null,
  said: null,
  startedAt: at,
  endedAt: at,
} as const;
const approval = {
  ...step,
  name: "approve",
  kind: "ask",
  status: "running",
  threadId: null,
  endedAt: null,
} as const;
const run = {
  runId: "review",
  workflow: "team-review",
  version: 1,
  title: "Team review",
  status: "waiting",
  detail: null,
  result: null,
  pauses: 0,
  retired: false,
  resumesAt: null,
  parentRunId: null,
  parentStep: null,
  startedAt: at,
  updatedAt: at,
  endedAt: null,
} as const;
it("links the correct agent and shows approval before implementation", async () => {
  const open = vi.fn();
  await using screen = await render(
    <TeamStages
      environmentId={host}
      run={run}
      steps={[
        { ...step, name: "review" },
        { ...step, name: "tests", threadId: "second" },
        approval,
      ]}
      onOpenThread={open}
    />,
  );
  await screen.getByRole("button", { name: /Code review/ }).click();
  expect(open).toHaveBeenCalledWith({ threadId: "child", environmentId: "host-b" });
  await expect.element(screen.getByText("Needs your approval")).toBeVisible();
  await expect.element(screen.getByText("Pending")).toBeVisible();
});

it("shows both reports before the decision and skips one it cannot read", async () => {
  const report = {
    findings: ["`src/retry.js:5` sends one call too many"],
    evidence: "Ran the project tests: 2 passed",
  };
  const tests = { ...step, name: "tests" };
  const review = { ...step, name: "review", result: report };
  const props = { environmentId: host, run, onOpenThread: vi.fn() };
  await using screen = await render(
    <TeamStages
      {...props}
      steps={[review, { ...tests, result: { findings: [], evidence: "" } }, approval]}
    />,
  );
  const card = screen.getByRole("article", { name: "Code review" });
  await expect.element(card.getByText(/sends one call too many/)).toBeVisible();
  await expect.element(card.getByText("1 finding")).toBeVisible();
  await expect.element(card.getByText(/Ran the project tests/)).not.toBeVisible();
  await card.getByText("How it was checked").click();
  await expect.element(card.getByText(/Ran the project tests/)).toBeVisible();
  await expect.element(screen.getByText("0 findings")).toBeVisible();
  await screen.rerender(
    <TeamStages
      {...props}
      steps={[review, { ...tests, result: { findings: "none" } }, approval]}
    />,
  );
  await expect
    .element(screen.getByRole("article", { name: "Test coverage" }))
    .not.toBeInTheDocument();
  await expect.element(card).toBeVisible();
});

it("says when an agent waits for you and fits a narrow column", async () => {
  const running = { ...step, name: "review", status: "running", endedAt: null } as const;
  const stages = (
    <div style={{ width: 300 }}>
      <TeamStages environmentId={host} run={run} steps={[running]} onOpenThread={vi.fn()} />
    </div>
  );
  state.shell = { hasPendingApprovals: true, hasPendingUserInput: false };
  try {
    await using screen = await render(stages);
    await expect.element(screen.getByText("Needs your approval")).toBeVisible();
    for (const item of screen.getByRole("listitem").elements())
      expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth);
  } finally {
    state.shell = null;
  }
  await using screen = await render(stages);
  await expect.element(screen.getByText("Running")).toBeVisible();
});

it("launches from the sidebar at phone width without a project default model", async () => {
  const { innerWidth: width, innerHeight: height } = window;
  state.enabled = true;
  state.allowed = true;
  state.hasDefault = false;
  state.start.mockReset().mockResolvedValue({ _tag: "Success", value: { runId: "narrow" } });
  await page.viewport(375, 720);
  try {
    await using screen = await render(
      <GTProvider locale="en" translations={await getTranslationsSnapshot("en")}>
        <SidebarProvider>
          <AgentActivity threads={[]} hosts={new Map()} projects={new Map()} onSelect={vi.fn()} />
        </SidebarProvider>
      </GTProvider>,
    );
    await screen.getByRole("button", { name: "Team mode" }).click();
    await page.getByRole("textbox", { name: "Review scope" }).fill("Review settings");
    const action = page.getByRole("button", { name: "Start team review" });
    await expect.element(action).toBeDisabled();
    await page.getByRole("button", { name: "Code review" }).click();
    const form = page.getByRole("dialog").element().querySelector("form")!;
    expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth + 1);
    await action.click();
    const model = { instanceId: "tester", model: "other-model" };
    expect(state.start).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ reviewer: model, tester: model, implementer: model }),
      }),
    );
  } finally {
    state.hasDefault = true;
    await page.viewport(width, height);
  }
});
