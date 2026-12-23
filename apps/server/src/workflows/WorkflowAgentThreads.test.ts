import {
  DEFAULT_MODEL,
  EnvironmentId,
  type OrchestrationV2ThreadProjection,
  type RuntimeMode,
  ThreadId,
} from "@t3tools/contracts";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as ServerEnvironment from "../environment/ServerEnvironment.ts";
import * as ThreadIssueService from "../orchestration-v2/ThreadIssueService.ts";
import * as ThreadLaunch from "../orchestration-v2/ThreadLaunchService.ts";
import * as ThreadManagement from "../orchestration-v2/ThreadManagementService.ts";
import * as PeerLinks from "../peer/PeerLinks.ts";
import * as PeerMcpClient from "../peer/PeerMcpClient.ts";
import * as ProjectService from "../project/ProjectService.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as WorkflowAgentThreads from "./WorkflowAgentThreads.ts";
import { WorkflowAgents } from "./WorkflowAgents.ts";
import { unavailable as unavailableForge, WorkflowForge } from "./WorkflowForge.ts";

const launchedMode = (asked: RuntimeMode, maxRuntimeMode?: RuntimeMode) =>
  Effect.gen(function* () {
    const launched: Array<RuntimeMode> = [];
    const services = Layer.mergeAll(
      Layer.mock(ThreadManagement.ThreadManagementService)({}),
      Layer.mock(ThreadLaunch.ThreadLaunchService)({
        launch: (input) =>
          Effect.sync(() => {
            launched.push(input.runtimeMode);
            return {
              threadId: ThreadId.make("thread-1"),
              projection: {
                runs: [{ id: "run-1", userMessageId: input.initialMessage?.messageId }],
              } as unknown as OrchestrationV2ThreadProjection,
              resumed: false,
            };
          }),
      }),
      Layer.mock(ProjectService.ProjectService)({
        getById: () => Effect.succeedSome({ settings: {} } as never),
      }),
      Layer.mock(ThreadIssueService.ThreadIssueService)({}),
      Layer.mock(PeerLinks.PeerLinks)({}),
      Layer.mock(PeerMcpClient.PeerMcpClient)({}),
      Layer.mock(ProviderRegistry.ProviderRegistry)({}),
      Layer.mock(ServerEnvironment.ServerEnvironment)({
        getEnvironmentId: Effect.succeed(EnvironmentId.make("here")),
      }),
      Layer.succeed(WorkflowForge, unavailableForge),
      NodeCrypto.layer,
      ServerSettings.layerTest(
        {},
        maxRuntimeMode && {
          organization: "Example Corp",
          lockedSettings: [],
          limits: { maxRuntimeMode },
        },
      ),
    );
    yield* Effect.gen(function* () {
      const agents = yield* WorkflowAgents;
      yield* agents.start({
        key: "run-1/review/0",
        origin: { runId: "run-1", workflow: "team-review", step: "review" },
        title: "Code review",
        prompt: "Review.",
        outputSchema: undefined,
        model: { instanceId: "codex", model: DEFAULT_MODEL },
        project: "project-1",
        environment: undefined,
        thread: undefined,
        launch: { runtimeMode: asked },
      });
    }).pipe(Effect.provide(WorkflowAgentThreads.layer.pipe(Layer.provide(services))));
    return launched;
  });

it.effect.each([
  ["auto", "auto-accept-edits", "auto-accept-edits"],
  ["approval-required", "auto-accept-edits", "approval-required"],
  ["auto", undefined, "auto"],
] as const)("an agent asking for %s under a %s limit starts in %s", ([asked, limit, expected]) =>
  Effect.gen(function* () {
    assert.deepEqual(yield* launchedMode(asked, limit), [expected]);
  }),
);
