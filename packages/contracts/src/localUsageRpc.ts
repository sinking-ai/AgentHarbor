import * as Rpc from "effect/rpc/Rpc";
import * as RpcGroup from "effect/rpc/RpcGroup";
import * as Schema from "effect/Schema";
import { EnvironmentAuthorizationError } from "./auth.ts";
import { LocalUsageChunk, LocalUsageError, LocalUsageScanInput } from "./localUsage.ts";
import { LocalUsagePriceChunk } from "./localUsagePrices.ts";

import { DailyUsage } from "./dailyUsage.ts";

const QuotaLabel = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(96));
export const ProviderQuotaReport = Schema.Struct({
  generatedAt: Schema.String,
  providers: Schema.Array(
    Schema.Struct({
      name: QuotaLabel,
      updatedAt: Schema.NullOr(Schema.String),
      windows: Schema.Array(
        Schema.Struct({
          label: QuotaLabel,
          remainingPercent: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 100 })),
          resetAt: Schema.NullOr(Schema.String),
        }),
      ).check(Schema.isMaxLength(32)),
      credits: Schema.NullOr(Schema.Struct({ remaining: Schema.Finite, unit: QuotaLabel })),
      failed: Schema.Boolean,
    }),
  ).check(Schema.isMaxLength(64)),
});
export type ProviderQuotaReport = typeof ProviderQuotaReport.Type;

export const LOCAL_USAGE_METHODS = {
  quotas: "server.providerQuotas",
  daily: "server.dailyUsage",
  scan: "server.scanLocalUsage",
  prices: "server.localUsagePrices",
} as const;
const Error = Schema.Union([LocalUsageError, EnvironmentAuthorizationError]);
export const LocalUsageRpcGroup = RpcGroup.make(
  Rpc.make(LOCAL_USAGE_METHODS.quotas, {
    payload: Schema.Struct({}),
    success: ProviderQuotaReport,
    error: Error,
  }),
  Rpc.make(LOCAL_USAGE_METHODS.daily, {
    payload: Schema.Struct({}),
    success: DailyUsage,
    error: Error,
    stream: true,
  }),
  Rpc.make(LOCAL_USAGE_METHODS.scan, {
    payload: LocalUsageScanInput,
    success: LocalUsageChunk,
    error: Error,
    stream: true,
  }),
  Rpc.make(LOCAL_USAGE_METHODS.prices, {
    payload: Schema.Struct({ refresh: Schema.Boolean }),
    success: LocalUsagePriceChunk,
    error: Error,
    stream: true,
  }),
);
