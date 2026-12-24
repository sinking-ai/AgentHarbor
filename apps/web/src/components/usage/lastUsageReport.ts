import { DailyUsage, type EnvironmentId } from "@t3tools/contracts";
import type { DailyUsageReport } from "@t3tools/client-runtime/state/localUsage";
import * as Schema from "effect/Schema";
import { Atom } from "effect/reactivity";
import { getLocalStorageItem, setLocalStorageItem } from "../../hooks/useLocalStorage";

const Report = Schema.Struct({ days: Schema.Array(DailyUsage), readAt: Schema.Finite });

/** The last report of each host, so the dialog opens with numbers while a new one is read. */
export const lastReportAtom = Atom.family((id: EnvironmentId) => {
  const key = "agentharbor:usage-report:v1:" + id;
  return Atom.writable<DailyUsageReport | null, DailyUsageReport | null>(
    () => {
      try {
        return getLocalStorageItem(key, Report);
      } catch {
        return null;
      }
    },
    (ctx, report) => {
      ctx.setSelf(report);
      try {
        setLocalStorageItem(key, report, Schema.NullOr(Report));
      } catch (error) {
        console.warn("The usage report was not kept for next time.", error);
      }
    },
  );
});
