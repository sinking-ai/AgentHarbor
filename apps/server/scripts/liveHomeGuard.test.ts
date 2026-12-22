import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { dropResumableFamilies, runMigrateDevDb } from "./migrate-dev-db.ts";
import { runSqliteState } from "./t3-sqlite-state.ts";

const makeLiveHome = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = yield* fs.makeTempDirectoryScoped({ prefix: "live-home-guard-" });
  const baseDir = path.join(home, ".agentharbor");
  const database = path.join(baseDir, "userdata", "statev2.sqlite");
  yield* fs.makeDirectory(path.dirname(database), { recursive: true });
  yield* fs.writeFileString(database, "live data");
  return { home, baseDir, database };
});

it.layer(Layer.merge(NodeServices.layer, NodeCrypto.layerDigest))("live home guard", (it) => {
  it.effect("development database tools refuse the live ~/.agentharbor database", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const { home, baseDir, database } = yield* makeLiveHome;
      const refusal = <A, E extends { readonly _tag: string }, R>(tool: Effect.Effect<A, E, R>) =>
        tool.pipe(
          Effect.provideService(HostProcess.HomeDirectory, home),
          Effect.flip,
          Effect.map((error) => error._tag),
        );

      assert.equal(
        yield* refusal(runMigrateDevDb({ projects: 1, threadsPerProject: 1, baseDir })),
        "MigrateDevDbSharedHomeError",
      );
      assert.equal(yield* refusal(dropResumableFamilies(database)), "MigrateDevDbSharedHomeError");
      assert.equal(
        yield* refusal(runSqliteState({ operation: "exec", baseDir, sql: "DELETE FROM threads" })),
        "SqliteStateSharedHomeMutationError",
      );
      assert.equal(yield* fs.readFileString(database), "live data");
    }).pipe(Effect.scoped),
  );
});
