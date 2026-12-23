import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import {
  clientRpcRequiredScopes,
  AuthOrchestrationOperateScope,
  AuthOrchestrationReadScope,
  AuthTerminalOperateScope,
  DEFAULT_SERVER_SETTINGS,
  ProjectId,
  ProviderInstanceId,
  TeamReviewInput,
  WS_METHODS,
} from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { startTeamReview, teamFile } from "./TeamReview.ts";
import * as WorkflowRuntime from "./WorkflowRuntime.ts";
import * as Workflows from "./Workflows.ts";

const input = {
  project: ProjectId.make("p1"),
  baseRef: "HEAD",
  task: "Review pagination",
  requestId: "0eb44de7-df5a-44c0-b6ef-d1915d44dc13",
  template: "invalid",
};

it("requires both control scopes and read access and rejects unsafe or blank revisions", () => {
  assert.sameMembers(
    [...clientRpcRequiredScopes(WS_METHODS.workflowsStartTeamReview, input)],
    [AuthTerminalOperateScope, AuthOrchestrationOperateScope, AuthOrchestrationReadScope],
  );
  const decode = Schema.decodeUnknownOption(TeamReviewInput);
  assert.isTrue(Option.isSome(decode(input)));
  for (const change of [
    { baseRef: "--all" },
    { baseRef: " " },
    { task: " " },
    { task: "a".repeat(4001) },
    { requestId: "bad" },
  ]) {
    assert.isTrue(Option.isNone(decode({ ...input, ...change })));
  }
});

it.effect("pins the project revision and refuses disabled hosts and missing projects", () =>
  Effect.gen(function* () {
    const project = {
      id: input.project,
      title: "Demo",
      workspaceRoot: "/demo",
      scripts: [],
      deletedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      defaultModelSelection: null,
    };
    const sha = "a".repeat(40);
    const started: TeamReviewInput[] = [];
    const launch = (enabled: boolean, found: boolean) =>
      startTeamReview(
        input,
        { getById: () => Effect.succeed(found ? Option.some(project) : Option.none()) },
        {
          getSettings: Effect.succeed({
            ...DEFAULT_SERVER_SETTINGS,
            workflowsEnabled: enabled,
            defaultModelSelection: { instanceId: ProviderInstanceId.make("test"), model: "test" },
          }),
        },
        {
          resolveCommit: ({ cwd, revision }) => {
            assert.deepStrictEqual([cwd, revision], ["/demo", "HEAD"]);
            return Effect.succeed({ commitSha: sha });
          },
        },
        {
          review: (request) => {
            started.push(request);
            return Effect.succeed({ runId: "one" });
          },
        },
      );
    yield* Effect.flip(launch(false, true));
    yield* Effect.flip(launch(true, false));
    yield* launch(true, true);
    assert.deepStrictEqual(started, [{ ...input, baseRef: sha }]);
  }),
);

const fixture = Effect.fn("TeamReviewTest.fixture")(function* (
  unfinished: ReadonlyArray<{ readonly workflow: string; readonly version: number }> = [],
  earlierVersion = 2,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dir = yield* fs.makeTempDirectoryScoped({ prefix: "team-review-" });
  const template = yield* fs.readFileString(
    path.resolve(import.meta.dirname, "../../../../examples/workflows/team-review.ts"),
  );
  const earlier = yield* fs.readFileString(
    path.join(import.meta.dirname, `fixtures/team-review.v${earlierVersion}.txt`),
  );
  const starts: Array<Parameters<Workflows.Workflows["Service"]["start"]>> = [];
  const engine = Workflows.Workflows.of({
    ...Workflows.disabled,
    unfinished: Effect.succeed(unfinished),
    start: (...started) => {
      starts.push(started);
      return Effect.succeed({ runId: "run" });
    },
  });
  const open = WorkflowRuntime.make(
    Effect.succeed(() => Layer.succeed(Workflows.Workflows, engine)),
    dir,
    Effect.succeed(false),
  ).pipe(Effect.map(Context.get(WorkflowRuntime.WorkflowDefinitions)));
  return { fs, file: path.join(dir, teamFile), template, earlier, starts, open };
});

it.effect(
  "installs the bundled template once, serializes retries, and preserves a custom file",
  () =>
    Effect.gen(function* () {
      const { fs, file, template, starts, open } = yield* fixture();
      const definitions = yield* open;
      const tester = { instanceId: ProviderInstanceId.make("other"), model: "other-model" };
      yield* Effect.flip(definitions.review(input));
      assert.isFalse(yield* fs.exists(file));
      const review = definitions.review({ ...input, template, tester });
      yield* Effect.all([review, review], { concurrency: 2 });
      assert.equal(yield* fs.readFileString(file), template.replaceAll("\r\n", "\n"));
      yield* fs.writeFileString(file, template + "\n// local changes");
      yield* Effect.flip(review);
      assert.equal(yield* fs.readFileString(file), template + "\n// local changes");
      const { project, baseRef, task, requestId } = input;
      assert.deepStrictEqual(
        starts,
        Array(2).fill([
          "team-review",
          { project, baseRef, task, tester },
          { idempotencyKey: "team-review:" + requestId, version: 3 },
        ]),
      );
    }).pipe(Effect.provide(NodeServices.layer), Effect.scoped),
);

it.effect.each([1, 2])("replaces an untouched v%s template, never an edited one", (version) =>
  Effect.gen(function* () {
    const { fs, file, template, earlier, starts, open } = yield* fixture([], version);
    yield* fs.writeFileString(file, earlier + "\n// local changes");
    const definitions = yield* open;
    const review = definitions.review({ ...input, template });
    assert.include((yield* Effect.flip(review)).message, "No existing file was replaced");
    assert.equal(yield* fs.readFileString(file), earlier + "\n// local changes");
    yield* fs.writeFileString(file, earlier.replaceAll("\n", "\r\n"));
    yield* review;
    assert.equal(yield* fs.readFileString(file), template.replaceAll("\r\n", "\n"));
    assert.lengthOf(starts, 1);
  }).pipe(Effect.provide(NodeServices.layer), Effect.scoped),
);

it.effect("keeps an earlier template its unfinished runs need, and says what to do", () =>
  Effect.gen(function* () {
    const { fs, file, template, earlier, starts, open } = yield* fixture([
      { workflow: "team-review", version: 2 },
    ]);
    yield* fs.writeFileString(file, earlier);
    const definitions = yield* open;
    const refused = yield* Effect.flip(definitions.review({ ...input, template }));
    assert.include(refused.message, "still open under Team tasks");
    assert.equal(yield* fs.readFileString(file), earlier);
    assert.lengthOf(starts, 0);
  }).pipe(Effect.provide(NodeServices.layer), Effect.scoped),
);
