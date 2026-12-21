import { expect, it } from "vite-plus/test";
import * as Effect from "effect/Effect";
import { Atom, AtomRegistry, AsyncResult } from "effect/reactivity";
import { EnvironmentId } from "@t3tools/contracts";
import { createLocalUsageViewAtoms } from "./localUsageView.ts";
import type { DailyUsage } from "@t3tools/contracts";
type Report = { days: readonly DailyUsage[]; readAt: number };

const id = EnvironmentId.make("local");
const previous: Report = { readAt: 1, days: [] };

it("shows a dated preview only while a selected connected environment is loading", () => {
  const registry = AtomRegistry.make();
  const cached = Atom.make<Report | null>(previous);
  const scan = Atom.make<AsyncResult.AsyncResult<Report>>(AsyncResult.initial());
  const environments = Atom.make([
    { environmentId: id, label: "Local", connection: { phase: "connected" } },
  ]);
  const canManage = Atom.make(false);
  const usage = {
    permissionAtom: () => Atom.make(true),
    cachedSnapshotAtom: () => cached,
    scanAtom: () => scan,
    quotas: {
      label: "server.providerQuotas",
      permissionAtom: () => canManage,
      requiredScopes: () => [],
      run: () => Effect.succeed({ generatedAt: "2026-11-30T08:00:00Z", providers: [] }),
    },
  };
  const view = createLocalUsageViewAtoms(usage, environments);
  try {
    expect(registry.get(view.summary).previewAt).toBe(1);
    expect(registry.get(view.quotaHosts)).toHaveLength(0);
    registry.set(canManage, true);
    expect(registry.get(view.quotaHosts)).toHaveLength(1);
    registry.set(view.excluded, new Set([id]));
    expect(registry.get(view.quotaHosts)).toHaveLength(0);
    registry.set(view.excluded, new Set());
    expect(registry.get(view.quotaHosts)).toHaveLength(1);
    registry.set(environments, [
      { environmentId: id, label: "Local", connection: { phase: "disconnected" } },
    ]);
    expect(registry.get(view.summary).previewAt).toBeNull();
    expect(registry.get(view.summary).ready).toBe(0);
    expect(registry.get(view.quotaHosts)).toHaveLength(0);
    registry.set(environments, [
      { environmentId: id, label: "Local", connection: { phase: "connected" } },
    ]);
    registry.set(scan, AsyncResult.success({ readAt: 100, days: [] }));
    expect(registry.get(view.summary).previewAt).toBeNull();
    expect(registry.get(view.summary).ready).toBe(1);
  } finally {
    registry.dispose();
  }
});
