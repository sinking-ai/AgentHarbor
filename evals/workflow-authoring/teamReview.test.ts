// @effect-diagnostics nodeBuiltinImport:off
import * as NodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { expect, it } from "vite-plus/test";
import { type AgentTurnInput, grade } from "./grade.ts";

const file = NodePath.resolve(import.meta.dirname, "../../examples/workflows/team-review.ts");
const agent = (turn: AgentTurnInput) =>
  turn.outputSchema
    ? { output: { findings: [turn.origin.step + "-finding"], evidence: "sample" } }
    : { reply: "Fixed." };

it("the shipped team review waits for both reports and approval before making an isolated edit", async () => {
  const problems = await grade(file, {
    id: "team-review",
    source: file,
    task: "Run both branches of the team review template",
    scenarios: ["Stop", "Implement"].map((choice) => ({
      name: choice,
      agent,
      check: (world) =>
        world.server(
          Effect.fn(function* (engine) {
            const { runId } = yield* engine.start(
              "team-review",
              {
                project: "p1",
                baseRef: "main",
                task: "Inspect sorting",
                tester: { instanceId: "test", model: "m" },
              },
              { idempotencyKey: choice },
            );
            const question = yield* world.asks(engine, runId);
            if (Option.isNone(question) || world.turns.length !== 2)
              return ["Expected two agents followed by approval"];
            expect(
              world.turns.find((turn) => turn.origin.step === "tests")?.model?.instanceId,
            ).toBe("test");
            expect(world.turns.every((turn) => turn.launch?.interactionMode === "plan")).toBe(true);
            yield* engine.signal({ runId, wait: question.value }, { choice }, { id: "decision" });
            const done = yield* world.reaches(engine, runId, "completed", "stopped", "paused");
            expect(Option.getOrNull(done)?.status).toBe(
              choice === "Stop" ? "stopped" : "completed",
            );
            expect(world.turns).toHaveLength(choice === "Stop" ? 2 : 3);
            expect(
              world.turns.every(
                (turn) =>
                  turn.launch?.workspace?.type === "worktree" &&
                  turn.launch.runtimeMode ===
                    (turn.origin.step === "implement" ? "approval-required" : "auto"),
              ),
            ).toBe(true);
            if (choice === "Implement") {
              expect(world.turns[2]?.prompt).toContain("review-finding");
              expect(world.turns[2]?.prompt).toContain("tests-finding");
            }
            return [];
          }),
        ),
    })),
  });
  expect(problems).toEqual([]);
});

it("a team review waiting for a decision holds up no other project", async () => {
  const problems = await grade(file, {
    id: "team-review-waiting",
    source: file,
    task: "Review a second project while the first waits for a decision",
    scenarios: [
      {
        name: "second project",
        agent,
        check: (world) =>
          world.server(
            Effect.fn(function* (engine) {
              const reviews = yield* Effect.forEach(["p1", "p2"], (project) =>
                Effect.gen(function* () {
                  const { runId } = yield* engine.start(
                    "team-review",
                    { project, baseRef: "main", task: "Inspect sorting" },
                    { idempotencyKey: project },
                  );
                  return { runId, question: yield* world.asks(engine, runId) };
                }),
              );
              expect(reviews.map(({ question }) => Option.isSome(question))).toEqual([true, true]);
              const [first] = reviews;
              yield* engine.signal(
                { runId: first!.runId, wait: Option.getOrThrow(first!.question) },
                { choice: "Implement" },
                { id: "decision" },
              );
              const done = yield* world.reaches(engine, first!.runId, "completed", "paused");
              expect(Option.getOrNull(done)?.status).toBe("completed");
              expect(world.turns.map((turn) => turn.origin.step)).toEqual([
                "review",
                "tests",
                "review",
                "tests",
                "implement",
              ]);
              return [];
            }),
          ),
      },
    ],
  });
  expect(problems).toEqual([]);
});
