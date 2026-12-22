import type { WorkflowRun, WorkflowStep } from "@t3tools/contracts";
import { useGT } from "gt-react";
import {
  ArrowUpRightIcon,
  CheckCircle2Icon,
  CircleIcon,
  CircleAlertIcon,
  CircleDotIcon,
} from "lucide-react";

import type { WorkflowThreadTarget } from "./WorkflowRunFeed";

export function TeamStages({
  run,
  steps,
  onOpenThread,
}: {
  run: WorkflowRun;
  steps: readonly WorkflowStep[];
  onOpenThread: (thread: WorkflowThreadTarget) => void;
}) {
  const gt = useGT();
  const stages = [
    { name: "review", title: gt("Code review") },
    { name: "tests", title: gt("Test coverage") },
    { name: "approve", title: gt("Your decision") },
    { name: "implement", title: gt("Apply fixes") },
  ];
  return (
    <ol aria-label={gt("Team progress")} className="grid grid-cols-2 gap-2 py-3 lg:grid-cols-4">
      {stages.map(({ name, title }) => {
        const step = steps.find((item) => item.name === name);
        const target = step?.threadId
          ? { threadId: step.threadId, environmentId: step.environmentId }
          : null;
        const done = step?.status === "completed";
        const failed = step?.status === "failed";
        const active = step?.status === "running" && run.endedAt === null;
        const status = done
          ? gt("Completed")
          : failed
            ? gt("Failed")
            : run.endedAt !== null
              ? step
                ? gt("Stopped")
                : gt("Skipped")
              : run.status === "paused" && active
                ? gt("Paused")
                : active
                  ? name === "approve"
                    ? gt("Needs your approval")
                    : gt("Running")
                  : gt("Pending");
        const Icon = done
          ? CheckCircle2Icon
          : failed
            ? CircleAlertIcon
            : active
              ? CircleDotIcon
              : CircleIcon;
        const content = (
          <>
            <span className="flex items-center justify-between gap-1 font-medium">
              {title}
              {target ? <ArrowUpRightIcon aria-hidden className="size-3.5" /> : null}
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Icon
                aria-hidden
                className={
                  done
                    ? "size-3.5 text-success"
                    : failed
                      ? "size-3.5 text-destructive-foreground"
                      : active
                        ? "size-3.5 text-info-foreground"
                        : "size-3.5"
                }
              />
              {status}
            </span>
          </>
        );
        return (
          <li key={name} className="rounded-lg border bg-card text-xs">
            {target ? (
              <button
                type="button"
                className="grid h-full w-full gap-1.5 rounded-lg p-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset"
                onClick={() => onOpenThread(target)}
              >
                {content}
              </button>
            ) : (
              <div className="grid gap-1.5 p-3">{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
