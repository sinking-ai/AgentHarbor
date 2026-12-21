import "../../index.css";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { GTProvider, getTranslationsSnapshot } from "gt-react";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import { makeThreadFixture } from "../../test-fixtures";
import { SidebarProvider } from "../ui/sidebar";
import { AgentActivity, activityRows } from "./AgentActivity";

it("keeps same-id hosts distinct and sends the user to the selected request", async () => {
  const host = EnvironmentId.make("remote");
  const thread = makeThreadFixture({ title: "Approval needed", id: ThreadId.make("a") });
  const threads = [
    { ...thread, hasPendingApprovals: true },
    { ...thread, environmentId: host, hasPendingUserInput: true, title: "Clarification" },
    { ...thread, hasPendingUserInput: true, archivedAt: "2026-09-01T12:00:00Z", title: "Archived" },
  ];
  expect(activityRows(threads, {}).map((row) => row.status)).toEqual(["approval", "input"]);
  const onSelect = vi.fn();
  await using _screen = await render(
    <GTProvider locale="en" translations={await getTranslationsSnapshot("en")}>
      <SidebarProvider>
        <AgentActivity
          threads={threads}
          hosts={new Map([[host, "Studio Mac"]])}
          projects={new Map()}
          onSelect={onSelect}
        />
      </SidebarProvider>
    </GTProvider>,
    { router: false },
  );
  await page.getByRole("button", { name: "Agent activity" }).click();
  await expect.element(page.getByRole("button", { name: "Needs attention 2" })).toBeVisible();
  await page.getByRole("searchbox").fill("Studio Mac");
  await expect.element(page.getByText("Approval needed")).not.toBeInTheDocument();
  await page.getByText("Clarification").click();
  expect(onSelect).toHaveBeenCalledExactlyOnceWith({ environmentId: host, threadId: thread.id });
});
