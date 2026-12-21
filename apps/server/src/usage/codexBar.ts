import { LocalUsageError, type ProviderQuotaReport } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import { ProcessRunner } from "../processRunner.ts";

const decode = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      schemaVersion: Schema.Literal(1),
      generatedAt: Schema.String,
      providers: Schema.Array(Schema.Unknown),
    }),
  ),
);
const label = Schema.Trimmed.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(96),
  Schema.isPattern(/^[^\p{Cc}@]+$/u),
);
const provider = Schema.decodeUnknownOption(
  Schema.Struct({
    enabled: Schema.Boolean,
    name: label,
    updatedAt: Schema.optional(Schema.Unknown),
    windows: Schema.optional(Schema.Unknown),
    credits: Schema.optional(Schema.Unknown),
    error: Schema.optional(Schema.Unknown),
  }),
);
const windows = Schema.decodeUnknownOption(Schema.Array(Schema.Unknown));
const windowRow = Schema.decodeUnknownOption(
  Schema.Struct({
    label,
    idle: Schema.optional(Schema.Boolean),
    remainingPercent: Schema.optional(Schema.NullOr(Schema.Finite)),
    usedPercent: Schema.optional(Schema.NullOr(Schema.Finite)),
    resetAt: Schema.optional(Schema.Unknown),
  }),
);
const credits = Schema.decodeUnknownOption(
  Schema.Struct({ remaining: Schema.Finite, unit: label }),
);
const timestamp = (value: unknown) =>
  typeof value === "string" &&
  value.length <= 40 &&
  /^\d{4}-\d\d-\d\dT/.test(value) &&
  Number.isFinite(Date.parse(value))
    ? value
    : null;
const invalid = () => new LocalUsageError({ detail: "Invalid CodexBar dashboard." });

function readWindows(raw: unknown) {
  return Option.getOrElse(windows(raw), () => [])
    .flatMap((value) => {
      const parsed = windowRow(value);
      if (Option.isNone(parsed) || parsed.value.idle) return [];
      const row = parsed.value;
      const remainingPercent =
        row.remainingPercent ?? (row.usedPercent == null ? null : 100 - row.usedPercent);
      if (remainingPercent === null || remainingPercent < 0 || remainingPercent > 100) return [];
      return [{ label: row.label, remainingPercent, resetAt: timestamp(row.resetAt) }];
    })
    .slice(0, 32);
}

// Redacted identity still includes an email domain. Never forward the raw CLI payload or diagnostics.
export const parseDashboard = Effect.fn("CodexBar.parseDashboard")(function* (stdout: string) {
  const snapshot = yield* decode(stdout).pipe(Effect.mapError(invalid));
  const generatedAt = timestamp(snapshot.generatedAt);
  if (!generatedAt) return yield* invalid();
  const providers = snapshot.providers
    .flatMap((raw) => {
      const parsed = provider(raw);
      if (Option.isNone(parsed) || !parsed.value.enabled) return [];
      const row = parsed.value;
      const failed = row.error != null;
      return [
        {
          name: row.name,
          updatedAt: timestamp(row.updatedAt),
          failed,
          windows: failed ? [] : readWindows(row.windows),
          credits: failed ? null : Option.getOrNull(credits(row.credits)),
        },
      ];
    })
    .slice(0, 64);
  return { generatedAt, providers } satisfies ProviderQuotaReport;
});

export const makeProviderQuotas = Effect.fn("LocalUsage.makeProviderQuotas")(function* (
  stateDir: string,
) {
  const runner = yield* ProcessRunner;
  const command = (yield* HostProcess.Environment).AGENTHARBOR_CODEXBAR_BIN?.trim() || "codexbar";
  const lock = yield* Semaphore.make(1);
  const read = Effect.gen(function* () {
    const result = yield* runner
      .run({
        command,
        cwd: stateDir,
        args: ["dashboard", "--identity", "redacted", "--no-cost", "--timeout", "25"],
        timeout: "30 seconds",
        maxOutputBytes: 512 * 1024,
      })
      .pipe(Effect.mapError(() => new LocalUsageError({ detail: "Could not run CodexBar." })));
    if (
      result.code !== 0 ||
      result.timedOut ||
      result.stdoutTruncated ||
      result.stdoutInvalidUtf8
    ) {
      return yield* invalid();
    }
    return yield* parseDashboard(result.stdout);
  });
  return lock.withPermits(1)(read);
});
