import { EnvironmentId } from "@t3tools/contracts";
import { AtomRegistry } from "effect/reactivity";
import { expect, it } from "vite-plus/test";
import { lastReportAtom } from "./lastUsageReport";

it("keeps each host's last report for the next start", () => {
  const report = {
    readAt: 1,
    days: [{ period: "2026-12-24", totalTokens: 7, totalCost: 0.5, agents: [] }],
  };
  const local = EnvironmentId.make("local");
  const first = AtomRegistry.make();
  first.set(lastReportAtom(local), report);
  first.dispose();
  const next = AtomRegistry.make();
  expect(next.get(lastReportAtom(local))).toEqual(report);
  expect(next.get(lastReportAtom(EnvironmentId.make("other")))).toBeNull();
  next.dispose();
});
