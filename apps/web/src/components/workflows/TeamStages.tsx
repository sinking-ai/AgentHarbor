import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId, type WorkflowRun, type WorkflowStep } from "@t3tools/contracts";
import { useGT } from "gt-react";
import {
  ArrowUpRightIcon,
  CheckCircle2Icon,
  CircleIcon,
  CircleAlertIcon,
  CircleDotIcon,
} from "lucide-react";

import { useQuietThreadShell } from "../../state/entities";
import { TeamReports } from "./TeamReports";
import type { WorkflowThreadTarget } from "./useWorkflowThreadOpen";

const STATE_ICON = {
  done: { Icon: CheckCircle2Icon, className: "size-3.5 shrink-0 text-success" },
  failed: { Icon: CircleAlertIcon, className: "size-3.5 shrink-0 text-destructive-foreground" },
  input: { Icon: CircleDotIcon, className: "size-3.5 shrink-0 text-warning-foreground" },
  working: { Icon: CircleDotIcon, className: "size-3.5 shrink-0 text-info-foreground" },
  quiet: { Icon: CircleIcon, className: "size-3.5 shrink-0" },
};

function useStageState(environmentId: EnvironmentId, run: WorkflowRun, step?: WorkflowStep) {
  const gt = useGT();
  const shell = useQuietThreadShell(
    step?.threadId
      ? scopeThreadRef(
          step.environmentId === null ? environmentId : EnvironmentId.make(step.environmentId),
          ThreadId.make(step.threadId),
        )
      : null,
  );
  if (step?.status === "completed") return { tone: "done", label: gt("Completed") } as const;
  if (step?.status === "failed") return { tone: "failed", label: gt("Failed") } as const;
  if (run.endedAt !== null)
    return { tone: "quiet", label: step ? gt("Stopped") : gt("Skipped") } as const;
  if (step === undefined)
    return {
      tone: "quiet",
      label: gt("Pending", { $context: "a team review stage that has not started" }),
    } as const;
  if (run.status === "paused") return { tone: "working", label: gt("Paused") } as const;
  if (shell?.hasPendingUserInput === true)
    return {
      tone: "input",
      label: gt("Asks you", { $context: "a workflow step waits on a person's answer" }),
    } as const;
  if (step.kind === "ask" || shell?.hasPendingApprovals === true)
    return { tone: "input", label: gt("Needs your approval") } as const;
  return { tone: "working", label: gt("Running") } as const;
}

function TeamStage({
  environmentId,
  run,
  step,
  title,
  onOpenThread,
}: {
  environmentId: EnvironmentId;
  run: WorkflowRun;
  step: WorkflowStep | undefined;
  title: string;
  onOpenThread: (thread: WorkflowThreadTarget) => void;
}) {
  const { tone, label } = useStageState(environmentId, run, step);
  const target = step?.threadId
    ? { threadId: step.threadId, environmentId: step.environmentId }
    : null;
  const { Icon, className } = STATE_ICON[tone];
  const content = (
    <>
      <span className="flex min-w-0 items-center justify-between gap-1 font-medium">
        <span className="min-w-0 break-words">{title}</span>
        {target ? <ArrowUpRightIcon aria-hidden className="size-3.5 shrink-0" /> : null}
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <Icon aria-hidden className={className} />
        <span className="min-w-0 break-words">{label}</span>
      </span>
    </>
  );
  return (
    <li className="min-w-0 rounded-lg border bg-card text-xs">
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
}

export function TeamStages({
  environmentId,
  run,
  steps,
  onOpenThread,
}: {
  environmentId: EnvironmentId;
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
    <div className="@container/team">
      <ol
        aria-label={gt("Team progress")}
        className="grid grid-cols-2 gap-2 py-3 @2xl/team:grid-cols-4"
      >
        {stages.map(({ name, title }) => (
          <TeamStage
            key={name}
            environmentId={environmentId}
            run={run}
            step={steps.find((item) => item.name === name)}
            title={title}
            onOpenThread={onOpenThread}
          />
        ))}
      </ol>
      <TeamReports steps={steps} />
    </div>
  );
}
