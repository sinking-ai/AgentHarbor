import { createLocalUsageAtoms } from "@t3tools/client-runtime/state/localUsage";
import { createLocalUsageViewAtoms } from "@t3tools/client-runtime/state/localUsageView";
import { Atom } from "effect/reactivity";
import { connectionAtomRuntime } from "../../connection/runtime";
import { environmentPresentations } from "../../state/presentation";
import { lastReportAtom } from "./lastUsageReport";

const usage = createLocalUsageAtoms(connectionAtomRuntime, lastReportAtom);
const environments = Atom.make((get) =>
  [...get(environmentPresentations.presentationsAtom)].map(([environmentId, value]) => ({
    environmentId,
    label: value.entry.target.label,
    connection: value.connection,
  })),
);

export function createUsageView() {
  return createLocalUsageViewAtoms(usage, environments);
}
export type UsageView = ReturnType<typeof createUsageView>;
