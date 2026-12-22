import { useAtomValue } from "@effect/atom-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { allWorkflowRunNodes, groupWorkflowRuns } from "@t3tools/client-runtime/workflows";
import type { EnvironmentId, ScopedProjectRef, TeamReviewInput } from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useGT, useMessages } from "gt-react";
import { ArrowRightIcon, UsersIcon } from "lucide-react";
import { useRef, useState } from "react";

import template from "../../../../../examples/workflows/team-review.ts?raw";
import { randomUUID } from "../../lib/utils";
import { useProjects, useServerConfigs } from "../../state/entities";
import {
  useConnectedEnvironmentIds,
  useEnvironments,
  usePrimaryEnvironmentId,
} from "../../state/environments";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogHeader, DialogPanel, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { TeamModelFields, type TeamModels } from "./TeamModels";
import { WorkflowStateWord } from "./WorkflowRunFeed";

type OpenRun = (runId: string) => void;

function RecentReviews({
  environmentId,
  openRun,
}: {
  environmentId: EnvironmentId;
  openRun: OpenRun;
}) {
  const gt = useGT();
  const live = useEnvironmentQuery(serverEnvironment.workflowsLive({ environmentId, input: {} }));
  if (live.error) return <p role="alert">{live.error}</p>;
  if (!live.data) return <p role="status">{gt("Loading team tasks…")}</p>;
  const runs = live.data.runs.filter((run) => run.workflow === "team-review");
  const nodes = allWorkflowRunNodes(groupWorkflowRuns([], runs, live.data.questions));
  const priority = (node: (typeof nodes)[number]) =>
    node.questions.length || node.run.status === "paused" ? 0 : node.run.endedAt === null ? 1 : 2;
  const recent = nodes.toSorted(
    (a, b) => priority(a) - priority(b) || b.run.updatedAt.localeCompare(a.run.updatedAt),
  );
  return (
    <section className="grid min-w-0 gap-1 border-t pt-3">
      <h3 className="text-sm font-medium">{gt("Team tasks")}</h3>
      {!recent.length ? (
        <p className="text-xs text-muted-foreground">{gt("No team reviews on this host yet.")}</p>
      ) : null}
      {recent.slice(0, 6).map((node) => (
        <button
          key={node.run.runId}
          type="button"
          onClick={() => openRun(node.run.runId)}
          className="flex min-w-0 items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset"
        >
          <span className="min-w-0 flex-1 truncate">{node.run.title}</span>
          <WorkflowStateWord node={node} />
          <ArrowRightIcon className="size-3.5 text-muted-foreground" />
        </button>
      ))}
    </section>
  );
}

function useLaunch(environmentId: EnvironmentId, openRun: OpenRun) {
  const gt = useGT();
  const m = useMessages();
  const command = useAtomCommand(serverEnvironment.startTeamReview, { label: "start team review" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<{ key: string; requestId: string } | null>(null);
  const inFlight = useRef(false);
  const submit = async (
    form: HTMLFormElement,
    input: Omit<TeamReviewInput, "requestId" | "template">,
  ) => {
    if (inFlight.current) return;
    const key = JSON.stringify(input);
    if (attempt.current?.key !== key) attempt.current = { key, requestId: randomUUID() };
    const { requestId } = attempt.current;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const result = await command({ environmentId, input: { ...input, template, requestId } });
    inFlight.current = false;
    setBusy(false);
    if (!form.isConnected) return;
    if (result._tag === "Success") {
      attempt.current = null;
      openRun(result.value.runId);
      return;
    }
    setError(
      (isAtomCommandInterrupted(result)
        ? null
        : thrownErrorMessage(squashAtomCommandFailure(result), m)) ??
        gt("Could not confirm the launch. Retry to find the same run."),
    );
  };
  return { submit, busy, error };
}

function ReviewForm({
  environmentId,
  preferred,
  openRun,
}: {
  environmentId: EnvironmentId;
  preferred?: ScopedProjectRef | undefined;
  openRun: OpenRun;
}) {
  const gt = useGT();
  const settings = useServerConfigs().get(environmentId)?.settings;
  const allowed = useAtomValue(serverEnvironment.startTeamReview.permissionAtom(environmentId));
  const projects = useProjects().filter(
    (p) => p.environmentId === environmentId && !p.isScratch && !p.archivedAt,
  );
  const [picked, setPicked] = useState<string | null>(
    preferred?.environmentId === environmentId ? preferred.projectId : null,
  );
  const project =
    picked === null && projects.length === 1 ? projects[0] : projects.find((p) => p.id === picked);
  const [baseRef, setBaseRef] = useState("HEAD");
  const [models, setModels] = useState<TeamModels>({});
  const [task, setTask] = useState("");
  const { submit, busy, error } = useLaunch(environmentId, openRun);
  if (!allowed) return <p>{gt("Starting a review requires terminal and agent access.")}</p>;
  if (!projects.length || !settings)
    return <p>{gt("Add a Git project on this host to start a team review.")}</p>;
  const model =
    project && resolveProjectSettings(settings, project.id, project).settings.defaultModelSelection;
  const valid =
    project &&
    (model || (models.reviewer && models.tester && models.implementer)) &&
    task.trim() &&
    baseRef.trim() &&
    !/^-|\s/.test(baseRef.trim());
  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && project && !busy)
          void submit(event.currentTarget, {
            ...models,
            project: project.id,
            task: task.trim(),
            baseRef: baseRef.trim(),
          });
      }}
    >
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <div className="grid min-w-0 gap-1">
          <span className="text-xs font-medium">{gt("Project")}</span>
          <Select
            value={project?.id ?? null}
            disabled={busy}
            onValueChange={(id) => {
              setPicked(id);
              setModels({});
            }}
          >
            <SelectTrigger aria-label={gt("Project")} className="w-full min-w-0">
              <SelectValue>{project?.title ?? gt("Choose project")}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.title} · {p.workspaceRoot}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
        <label className="grid gap-1 text-xs font-medium">
          {gt("Git revision")}
          <Input
            disabled={busy}
            value={baseRef}
            maxLength={256}
            onChange={(e) => setBaseRef(e.target.value)}
          />
        </label>
      </div>
      {project ? (
        <p className="break-all text-xs text-muted-foreground">{project.workspaceRoot}</p>
      ) : null}
      <label className="grid gap-1 text-xs font-medium">
        {gt("Review scope")}
        <Textarea
          rows={3}
          value={task}
          disabled={busy}
          maxLength={4000}
          onChange={(e) => setTask(e.target.value)}
          placeholder={gt("What should the team check?")}
        />
      </label>
      {project ? (
        <details open={!model || Object.keys(models).length > 0}>
          <summary className="cursor-pointer py-1 text-xs font-medium">
            {gt("Assign models")}
          </summary>
          <TeamModelFields
            environmentId={environmentId}
            project={project.id}
            defaultModel={model ?? null}
            busy={busy}
            models={models}
            change={setModels}
          />
        </details>
      ) : null}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {gt(
          "Two agents check committed code and tests in separate worktrees. A third can edit only after your approval. The first run creates team-review.ts on this host.",
        )}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive-foreground">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          {!project
            ? gt("Choose project")
            : Object.keys(models).length
              ? gt("Custom models")
              : model
                ? model.model
                : gt("Choose a model for this team.")}
        </span>
        <Button type="submit" size="sm" disabled={!valid || busy}>
          <UsersIcon />
          {busy ? gt("Starting…") : gt("Start team review")}
        </Button>
      </div>
    </form>
  );
}

export function TeamReviewPanel({
  preferred,
  fixedHost,
  onClose,
}: {
  preferred?: ScopedProjectRef | undefined;
  fixedHost?: EnvironmentId;
  onClose: () => void;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const connected = useConnectedEnvironmentIds();
  const { environments } = useEnvironments();
  const primary = usePrimaryEnvironmentId();
  const [picked, setPicked] = useState<EnvironmentId | null>(
    fixedHost ?? preferred?.environmentId ?? primary,
  );
  const host = fixedHost ?? picked ?? connected[0];
  const configs = useServerConfigs();
  const enabled = host && configs.get(host)?.settings.workflowsEnabled;
  const openRun = (run: string) => {
    if (!host) return;
    onClose();
    void navigate({ to: "/workflows", search: { env: host, run } });
  };
  return (
    <div className="grid min-w-0 gap-4 text-sm">
      {!fixedHost && host ? (
        <Select value={host} onValueChange={setPicked}>
          <SelectTrigger aria-label={gt("Host")} className="w-full">
            <SelectValue>
              {environments.find((e) => e.environmentId === host)?.label ?? host}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {environments
              .filter((e) => connected.includes(e.environmentId))
              .map((e) => (
                <SelectItem key={e.environmentId} value={e.environmentId}>
                  {e.label}
                </SelectItem>
              ))}
          </SelectPopup>
        </Select>
      ) : null}
      {!host || !connected.includes(host) ? (
        <p role="status">{gt("Connect to a host to see team tasks.")}</p>
      ) : !enabled ? (
        <p>
          {gt("Enable Workflows on this host in Settings → Labs.")}{" "}
          <Link className="underline" to="/settings/labs" onClick={onClose}>
            {gt("Open settings")}
          </Link>
        </p>
      ) : (
        <>
          <ReviewForm key={host} environmentId={host} openRun={openRun} preferred={preferred} />
          <RecentReviews environmentId={host} openRun={openRun} />
        </>
      )}
    </div>
  );
}

export function TeamReviewButton({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <UsersIcon />
        {gt("Team review")}
      </Button>
      {open ? (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>{gt("Team review")}</DialogTitle>
            </DialogHeader>
            <DialogPanel>
              <TeamReviewPanel fixedHost={environmentId} onClose={() => setOpen(false)} />
            </DialogPanel>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
