import {
  type TeamReviewInput,
  type WorkflowDefinitionChangeResult,
  WorkflowRequestError,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import * as Effect from "effect/Effect";
import * as Hex from "effect/encoding/Hex";
import * as Option from "effect/Option";

import type { GitWorkflowService } from "../git/GitWorkflowService.ts";
import type { ProjectService } from "../project/ProjectService.ts";
import type { ServerSettingsService } from "../serverSettings.ts";
import type { WorkflowDefinitions } from "./WorkflowRuntime.ts";
import type { Workflows } from "./Workflows.ts";

// Every template a release shipped, oldest first. The last is current and pins the browser's raw
// import, including on mixed-version connections. Append, never edit: a file that still matches an
// earlier one was not customized, so a launch may replace it.
const TEMPLATE_SHA256 = [
  "a0354ba22fcde00b722f9886923f4dbb5fc101783b96f8705ad50c5e7be0358f",
  "ddec9e72939662d7e60628461bfa4ebd4c1005589e7a054fa8841e36f35da8f7",
  "7bc7d70f0e4090388dda1a0d0d8b35861cffd100b934c34b00ed2842135be7bf",
];
const TEMPLATE_VERSION = 3;
export const teamFile = "team-review.ts";
const failure = (message: string) => new WorkflowRequestError({ message });
export const reviewsOff = failure("Enable Workflows in Settings → Labs on this host first.");

export const startTeamReview = Effect.fn("TeamReview.start")(function* (
  input: TeamReviewInput,
  projects: Pick<ProjectService["Service"], "getById">,
  settings: Pick<ServerSettingsService["Service"], "getSettings">,
  git: Pick<GitWorkflowService["Service"], "resolveCommit">,
  definitions: Pick<WorkflowDefinitions["Service"], "review">,
) {
  const config = yield* settings.getSettings.pipe(
    Effect.mapError(() => failure("Could not read settings.")),
  );
  if (!config.workflowsEnabled) return yield* reviewsOff;
  const project = yield* projects
    .getById(input.project)
    .pipe(Effect.mapError(() => failure("Could not read the project.")));
  if (Option.isNone(project) || project.value.archivedAt != null)
    return yield* failure("Choose an active project on this host.");
  if (
    (!input.reviewer || !input.tester || !input.implementer) &&
    !resolveProjectSettings(config, input.project, project.value).settings.defaultModelSelection
  )
    return yield* failure("Choose a default model for this project first.");
  const { commitSha } = yield* git
    .resolveCommit({ cwd: project.value.workspaceRoot, revision: input.baseRef })
    .pipe(Effect.mapError(() => failure("Choose a committed local Git revision in this project.")));
  return yield* definitions.review({ ...input, baseRef: commitSha });
});

const normalized = (source: string) => source.replaceAll("\r\n", "\n");
const sha256 = (source: string) =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(source))).pipe(
    Effect.map((digest) => Hex.encode(new Uint8Array(digest))),
  );

/** The template's file on this host, as the runtime reads, writes and runs it. */
export interface TemplateFile {
  /** Reads the folder again. False when a file cannot be used there. */
  readonly refresh: Effect.Effect<boolean>;
  /** The text last read, or nothing when there is no such file. */
  readonly text: () => string | undefined;
  /** Whether the text last read is what runs, not held back or broken. */
  readonly runs: () => boolean;
  readonly save: (
    source: string,
    exclusive: boolean,
  ) => Effect.Effect<WorkflowDefinitionChangeResult>;
}

const install = Effect.fn("TeamReview.install")(function* (
  source: string,
  file: TemplateFile,
  workflows: Pick<Workflows["Service"], "unfinished">,
) {
  const unusable = failure(
    "Check team-review.ts under Definitions. A different or unavailable template cannot be used. No existing file was replaced.",
  );
  if (!(yield* file.refresh)) return yield* unusable;
  const found = file.text();
  if (found === undefined || normalized(found) !== source) {
    if (found !== undefined && !TEMPLATE_SHA256.includes(yield* sha256(normalized(found))))
      return yield* unusable;
    const open = yield* workflows.unfinished;
    if (open.some((run) => run.workflow === "team-review" && run.version !== TEMPLATE_VERSION))
      return yield* failure(
        "This version of AgentHarbor updates the team review workflow. Finish or cancel the reviews still open under Team tasks, then start this one again.",
      );
    const { changed, problems } = yield* file.save(source, found === undefined);
    if (!changed)
      return yield* failure(
        ["Could not install team-review.ts.", ...problems.map(({ message }) => message)].join(" "),
      );
  }
  if (!file.runs()) return yield* unusable;
});

export type Review = (
  input: TeamReviewInput,
) => Effect.Effect<{ readonly runId: string }, WorkflowRequestError>;

export const launchReview = Effect.fn("TeamReview.launch")(function* (
  input: TeamReviewInput,
  file: TemplateFile,
  workflows: Pick<Workflows["Service"], "start" | "unfinished">,
) {
  const source = normalized(input.template);
  if ((yield* sha256(source)) !== TEMPLATE_SHA256.at(-1))
    return yield* failure(
      "The team review template differs from this server's version. Update the client and server together.",
    );
  yield* install(source, file, workflows);
  return yield* workflows
    .start(
      "team-review",
      {
        project: input.project,
        baseRef: input.baseRef,
        task: input.task,
        ...(input.reviewer ? { reviewer: input.reviewer } : {}),
        ...(input.tester ? { tester: input.tester } : {}),
        ...(input.implementer ? { implementer: input.implementer } : {}),
      },
      { idempotencyKey: "team-review:" + input.requestId, version: TEMPLATE_VERSION },
    )
    .pipe(Effect.mapError((error) => failure(error.message)));
});
