import {
  LOCAL_USAGE_METHODS,
  LocalUsageError,
  EnvironmentId,
  type DailyUsage,
} from "@t3tools/contracts";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { Atom, AtomRegistry } from "effect/reactivity";
import type { EnvironmentRegistry } from "../connection/registry.ts";
import { RpcPermissionGuard, runStreamGuarded } from "./client.ts";
import { runStreamInEnvironment } from "../state/environmentStreams.ts";
import { createEnvironmentRpcCommand } from "../state/runtime.ts";
import { createCommandPermissions } from "../state/commandPermissions.ts";

export type DailyUsageReport = { readonly days: readonly DailyUsage[]; readonly readAt: number };

type ReportAtom = Atom.Writable<DailyUsageReport | null, DailyUsageReport | null>;
const recentReportAtom = Atom.family((_id: EnvironmentId): ReportAtom =>
  Atom.make<DailyUsageReport | null>(null).pipe(Atom.setIdleTTL(5 * 60_000)),
);

export function createLocalUsageAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
  cachedSnapshotAtom: (id: EnvironmentId) => ReportAtom = recentReportAtom,
) {
  const method = LOCAL_USAGE_METHODS.daily;
  const permissions = createCommandPermissions(runtime, method);
  // One flat family: a family holds its members weakly, so a nested one would lose running scans.
  const scans = Atom.family((key: string) => {
    const id = EnvironmentId.make(key.slice(key.indexOf(":") + 1));
    return runtime
      .atom(
        Effect.gen(function* () {
          const registry = yield* AtomRegistry.AtomRegistry;
          const days = yield* runStreamInEnvironment(id, runStreamGuarded(method, {})).pipe(
            Stream.take(31),
            Stream.runCollect,
            Effect.timeout("130 seconds"),
            Effect.provideService(RpcPermissionGuard, {
              authorize: (target, tag, input) =>
                createCommandPermissions(runtime, tag).authorize(registry, target, input),
            }),
          );
          if (
            days.length !== 30 ||
            days.some((day, i) => i > 0 && days[i - 1]!.period >= day.period)
          ) {
            return yield* new LocalUsageError({ detail: "Incomplete ccusage daily report." });
          }
          const report: DailyUsageReport = { days, readAt: yield* Clock.currentTimeMillis };
          registry.set(cachedSnapshotAtom(id), report);
          return report;
        }),
      )
      .pipe(Atom.setIdleTTL(0));
  });
  return {
    quotas: createEnvironmentRpcCommand(runtime, {
      label: LOCAL_USAGE_METHODS.quotas,
      tag: LOCAL_USAGE_METHODS.quotas,
    }),
    permissionAtom: permissions.permissionAtom,
    cachedSnapshotAtom,
    scanAtom: (id: EnvironmentId, revision: number) => scans(revision + ":" + id),
  };
}
