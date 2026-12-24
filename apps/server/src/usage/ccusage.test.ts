import * as NodePath from "@effect/platform-node/NodePath";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Spawner from "effect/process/ChildProcessSpawner";
import * as Stream from "effect/Stream";
import * as TestClock from "effect/testing/TestClock";
import { ProcessRunner, type ProcessRunInput } from "../processRunner.ts";
import { expect, it } from "@effect/vitest";
import { makeDailyUsage, completeUsageDays } from "./ccusage.ts";

const platform = Layer.merge(NodePath.layerPosix, FileSystem.layerNoop({}));

const dates = [
  ...Array.from({ length: 28 }, (_, i) => "2026-11-" + String(i + 3).padStart(2, "0")),
  "2026-12-01",
  "2026-12-02",
];
const row = { period: "2026-11-30", totalTokens: 19, totalCost: 1, agents: [] };

it.effect("fills inactive dates through today across a month boundary", () =>
  Effect.gen(function* () {
    const days = yield* completeUsageDays([row], dates);
    expect(days).toHaveLength(30);
    expect(days[0]?.period).toBe("2026-11-03");
    expect(days.at(-3)).toEqual(row);
    expect(days.at(-1)).toMatchObject({ period: "2026-12-02", totalTokens: 0 });
  }),
);

it.effect("rejects duplicate and out-of-window dates", () =>
  Effect.gen(function* () {
    for (const rows of [[row, row], [{ ...row, period: "2026-10-30" }]]) {
      expect(yield* completeUsageDays(rows, dates).pipe(Effect.flip)).toMatchObject({
        _tag: "LocalUsageError",
      });
    }
  }),
);

function output(stdout: string, code = 0) {
  return {
    stdout,
    stderr: "",
    code: Spawner.ExitCode(code),
    timedOut: false,
    stdoutTruncated: false,
    stderrTruncated: false,
    stdoutInvalidUtf8: false,
    stderrInvalidUtf8: false,
  };
}

it.effect(
  "uses the same host calendar bounds in the command and response and strips unknown fields",
  () =>
    Effect.gen(function* () {
      let args: readonly string[] = [];
      const run = (input: ProcessRunInput) => {
        args = input.args;
        const period = args[args.indexOf("--until") + 1]!;
        return Effect.succeed(
          output(
            JSON.stringify({
              daily: [{ period, agents: [], totalTokens: 17, privateField: true }],
            }),
          ),
        );
      };
      const reader = yield* makeDailyUsage("/tmp").pipe(
        Effect.provideService(ProcessRunner, ProcessRunner.of({ run })),
        Effect.provide(platform),
      );
      const days = yield* Stream.runCollect(reader);
      expect(args.slice(0, 2)).toEqual(["--yes", "ccusage@latest"]);
      expect(days[0]?.period).toBe(args[args.indexOf("--since") + 1]);
      expect(days.at(-1)).toEqual({
        period: args[args.indexOf("--until") + 1],
        agents: [],
        totalTokens: 17,
      });
    }),
);

it.effect("discards partial output and lets the next request retry", () =>
  Effect.gen(function* () {
    const failed = output('{"daily":[]}', 1);
    const outputs = [failed, failed, output("malformed"), output('{"daily":[]}')];
    const reader = yield* makeDailyUsage("/tmp").pipe(
      Effect.provideService(ProcessRunner, {
        run: () => Effect.succeed(outputs.shift()!),
      }),
      Effect.provide(platform),
    );
    for (let i = 0; i < 2; i++) {
      expect(yield* Stream.runCollect(reader).pipe(Effect.flip)).toMatchObject({
        _tag: "LocalUsageError",
      });
    }
    expect(yield* Stream.runCollect(reader)).toHaveLength(30);
  }),
);

it.effect("reinstalls ccusage from its own npm cache when an interrupted install broke it", () =>
  Effect.gen(function* () {
    const steps: string[] = [];
    const reader = yield* makeDailyUsage("/state").pipe(
      Effect.provideService(ProcessRunner, {
        run: (input) => {
          steps.push("run " + input.env?.npm_config_cache);
          return Effect.succeed(steps.length === 1 ? output("", 190) : output('{"daily":[]}'));
        },
      }),
      Effect.provide(
        Layer.merge(
          NodePath.layerPosix,
          FileSystem.layerNoop({
            remove: (target) => Effect.sync(() => void steps.push("remove " + target)),
          }),
        ),
      ),
    );
    expect(yield* Stream.runCollect(reader)).toHaveLength(30);
    expect(steps).toEqual([
      "run /state/ccusage-npm",
      "remove /state/ccusage-npm/_npx",
      "run /state/ccusage-npm",
    ]);
  }),
);

it.effect("asks npm for a newer ccusage only until the first report of the day", () =>
  Effect.gen(function* () {
    const offline: boolean[] = [];
    const reader = yield* makeDailyUsage("/state").pipe(
      Effect.provideService(ProcessRunner, {
        run: (input) => {
          offline.push(input.args.includes("--prefer-offline"));
          return Effect.succeed(output('{"daily":[]}'));
        },
      }),
      Effect.provide(platform),
    );
    yield* Stream.runCollect(reader);
    yield* Stream.runCollect(reader);
    yield* TestClock.adjust("1 day");
    yield* Stream.runCollect(reader);
    expect(offline).toEqual([false, true, false]);
  }),
);

it.effect("cancels an in-flight command and releases the host for the next reader", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const stopped = yield* Deferred.make<void>();
    let calls = 0;
    const reader = yield* makeDailyUsage("/tmp").pipe(
      Effect.provideService(ProcessRunner, {
        run: () =>
          calls++ === 0
            ? Deferred.succeed(started, undefined).pipe(
                Effect.andThen(Effect.never),
                Effect.onInterrupt(() => Deferred.succeed(stopped, undefined)),
              )
            : Effect.succeed(output('{"daily":[]}')),
      }),
      Effect.provide(platform),
    );
    const fiber = yield* Stream.runCollect(reader).pipe(Effect.forkChild);
    yield* Deferred.await(started);
    yield* Fiber.interrupt(fiber);
    expect(yield* Deferred.isDone(stopped)).toBe(true);
    expect(yield* Stream.runCollect(reader)).toHaveLength(30);
  }),
);

it.effect("adds AgentHarbor Antigravity profiles unless ccusage would split a path", () =>
  Effect.gen(function* () {
    const cases = [
      {
        home: "/home/test",
        env: {},
        roots: [
          "/home/test/.gemini/antigravity",
          "/home/test/.gemini/antigravity-cli",
          "/home/test/.gemini/antigravity-ide",
          "/home/test/.gemini/antigravity-backup",
          "/home/test/.gemini/antigravity-acp",
          "/home/test/.config/antigravity",
          "/state/providers/antigravity",
        ],
      },
      {
        home: "/home/test",
        env: { ANTIGRAVITY_DATA_DIR: "/custom, ~/other" },
        roots: ["/custom", "/home/test/other", "/state/providers/antigravity"],
      },
      { home: "/home/a,b", env: {}, roots: undefined },
    ];
    for (const { home, env, roots } of cases) {
      let received: ProcessRunInput["env"];
      const reader = yield* makeDailyUsage("/state").pipe(
        Effect.provideService(ProcessRunner, {
          run: (input) => {
            received = input.env;
            return Effect.succeed(output('{"daily":[]}'));
          },
        }),
        Effect.provideService(HostProcess.Environment, env),
        Effect.provideService(HostProcess.HomeDirectory, home),
      );
      yield* Stream.runCollect(reader);
      expect(received?.DO_NOT_TRACK).toBe("1");
      expect(received?.ANTIGRAVITY_DATA_DIR?.split(",")).toEqual(roots);
    }
  }).pipe(Effect.provide(platform)),
);
