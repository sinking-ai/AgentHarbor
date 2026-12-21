import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Spawner from "effect/process/ChildProcessSpawner";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { ProcessRunner, type ProcessRunInput } from "../processRunner.ts";
import { makeProviderQuotas, parseDashboard } from "./codexBar.ts";

const generatedAt = "2026-12-01T09:00:00Z";
const snapshot = (providers: unknown[]) =>
  JSON.stringify({ schemaVersion: 1, generatedAt, providers, host: { name: "private" } });
it.effect(
  "keeps healthy windows and zero balances without exposing identity or provider diagnostics",
  () =>
    Effect.gen(function* () {
      const result = yield* parseDashboard(
        snapshot([
          {
            name: "Codex",
            enabled: true,
            identity: { accountEmail: "private@example.com" },
            windows: [
              { label: "Session", remainingPercent: 0, resetAt: generatedAt },
              { label: "Weekly", usedPercent: 72.5, resetAt: "bad" },
              { label: "No data", remainingPercent: null },
              { label: "Idle", idle: true, remainingPercent: 100 },
              { label: "Invalid", remainingPercent: 101 },
              null,
            ],
            credits: { remaining: 0, unit: "credits", account: "private" },
            accounts: [{ label: "private" }],
          },
          {
            name: "Claude",
            enabled: true,
            error: "private@example.com",
            windows: [{ label: "Session", remainingPercent: 70 }],
          },
          { name: "Disabled", enabled: false },
          null,
          {
            name: "Antigravity",
            enabled: true,
            windows: [{ label: "Gemini Pro", remainingPercent: 100 }],
            updatedAt: generatedAt,
          },
        ]),
      );
      expect(result).toEqual({
        generatedAt,
        providers: [
          {
            name: "Codex",
            updatedAt: null,
            failed: false,
            windows: [
              { label: "Session", remainingPercent: 0, resetAt: generatedAt },
              { label: "Weekly", remainingPercent: 27.5, resetAt: null },
            ],
            credits: { remaining: 0, unit: "credits" },
          },
          { name: "Claude", updatedAt: null, failed: true, windows: [], credits: null },
          {
            name: "Antigravity",
            updatedAt: generatedAt,
            failed: false,
            windows: [{ label: "Gemini Pro", remainingPercent: 100, resetAt: null }],
            credits: null,
          },
        ],
      });
    }),
);
it.effect("rejects invalid or incompatible snapshots", () =>
  Effect.gen(function* () {
    for (const raw of [
      "not JSON",
      JSON.stringify({ schemaVersion: 2, generatedAt, providers: [] }),
      JSON.stringify({ schemaVersion: 1, generatedAt: "bad", providers: [] }),
    ]) {
      expect(yield* parseDashboard(raw).pipe(Effect.flip)).toMatchObject({
        detail: "Invalid CodexBar dashboard.",
      });
    }
  }),
);
it.effect("runs only on demand with fixed arguments and retries after truncated output", () =>
  Effect.gen(function* () {
    const calls: ProcessRunInput[] = [];
    const read = yield* makeProviderQuotas("/state").pipe(
      Effect.provideService(HostProcess.Environment, {
        AGENTHARBOR_CODEXBAR_BIN: "/tools/codexbar",
      }),
      Effect.provideService(
        ProcessRunner,
        ProcessRunner.of({
          run(input) {
            calls.push(input);
            return Effect.succeed({
              stdout: snapshot([]),
              stderr: "private",
              code: Spawner.ExitCode(0),
              timedOut: false,
              stdoutTruncated: calls.length === 1,
              stderrTruncated: false,
              stdoutInvalidUtf8: false,
              stderrInvalidUtf8: false,
            });
          },
        }),
      ),
    );
    expect(calls).toHaveLength(0);
    expect(yield* read.pipe(Effect.flip)).toMatchObject({ detail: "Invalid CodexBar dashboard." });
    expect(yield* read).toEqual({ generatedAt, providers: [] });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      command: "/tools/codexbar",
      cwd: "/state",
      args: ["dashboard", "--identity", "redacted", "--no-cost", "--timeout", "25"],
      timeout: "30 seconds",
      maxOutputBytes: 524288,
    });
  }),
);
