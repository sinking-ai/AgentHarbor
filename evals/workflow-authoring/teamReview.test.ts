// @effect-diagnostics nodeBuiltinImport:off
import * as NodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { expect, it } from "vite-plus/test";
import { grade } from "./grade.ts";

it("the shipped team review waits for both reports and approval before making an isolated edit", async () => {
  const file = NodePath.resolve(import.meta.dirname, "../../examples/workflows/team-review.ts");
  const problems = await grade(file, {
    id: "team-review",
    source: file,
    task: "Run both branches of the team review template",
    scenarios: ["Stop", "Implement"].map((choice) => ({
      name: choice,
      agent: (turn) =>
        turn.outputSchema
          ? { output: { findings: [turn.origin.step + "-finding"], evidence: "sample" } }
          : { reply: "Fixed." },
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
                  turn.launch.runtimeMode === "approval-required",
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
