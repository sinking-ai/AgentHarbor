import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as ByteSize from "effect/ByteSize";
import * as Option from "effect/Option";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Layer from "effect/Layer";
import * as TestClock from "effect/testing/TestClock";
import { ExitCode } from "effect/process/ChildProcessSpawner";
import * as HostMetrics from "./HostMetrics.ts";
import * as ResourceMonitorBinary from "./ResourceMonitorBinary.ts";
import * as ProcessRunner from "../processRunner.ts";
import { hostMetrics } from "./HostMetricsModel.ts";

function testLayer(
  run: ProcessRunner.ProcessRunner["Service"]["run"],
  platform: NodeJS.Platform = "linux",
  filesystem = FileSystem.layerNoop({
    stat: () => Effect.die("Unknown mounts must not be probed"),
  }),
) {
  return Layer.effect(HostMetrics.HostMetrics, HostMetrics.make()).pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(ResourceMonitorBinary.ResourceMonitorBinary, {
          resolve: Effect.succeed("/monitor"),
        }),
        Layer.succeed(ProcessRunner.ProcessRunner, { run }),
        Layer.succeed(HostProcess.Platform, platform),
        filesystem,
      ),
    ),
  );
}

function directoryInfo(
  dev: bigint,
  type: FileSystem.File.Type = "Directory",
): FileSystem.File.Info {
  return {
    dev,
    type,
    size: ByteSize.bytes(0),
    mode: 0o755,
    mtime: Option.none(),
    atime: Option.none(),
    birthtime: Option.none(),
    ino: Option.none(),
    nlink: Option.none(),
    uid: Option.none(),
    gid: Option.none(),
    rdev: Option.none(),
    blksize: Option.none(),
    blocks: Option.none(),
  };
}

const metrics = (platform: string, mount: string) =>
  hostMetrics(
    {
      version: 2,
      sampledAt: 1000,
      bootTime: 1,
      network: null,
      disks: [
        {
          id: "42",
          mountPoints: [mount],
          totalBytes: 100,
          availableBytes: 40,
          device: "",
          canAggregate: true,
        },
      ],
    },
    null,
    { hostname: "test", platform },
  );

it.effect(
  "does not substitute the root disk when a project path disappears or its device is unknown",
  () =>
    Effect.gen(function* () {
      for (const filesystem of [
        FileSystem.layerNoop({}),
        FileSystem.layerNoop({ stat: () => Effect.succeed(directoryInfo(99n)) }),
      ]) {
        const result = yield* Effect.gen(function* () {
          const service = yield* HostMetrics.HostMetrics;
          return yield* service.forDirectory(metrics("linux", "/"), "/Volumes/removed/project");
        }).pipe(
          Effect.provide(testLayer(() => Effect.die("No collector needed"), "linux", filesystem)),
        );
        expect(result.projectDiskId).toBeNull();
      }
    }),
);

it.effect(
  "does not follow Windows junctions or probe UNC targets to identify the project disk",
  () => {
    const inspected: string[] = [];
    const filesystem = FileSystem.layerNoop({
      lstat: (path) =>
        Effect.sync(() => {
          inspected.push(path);
          return directoryInfo(42n, path === "C:\\work" ? "SymbolicLink" : "Directory");
        }),
    });
    return Effect.gen(function* () {
      const service = yield* HostMetrics.HostMetrics;
      const snapshot = metrics("win32", "C:\\");
      expect((yield* service.forDirectory(snapshot, "C:\\work\\project")).projectDiskId).toBeNull();
      expect(inspected).toEqual(["C:\\", "C:\\work"]);
      expect(
        (yield* service.forDirectory(snapshot, "\\\\attacker\\share")).projectDiskId,
      ).toBeNull();
      expect(inspected).toHaveLength(2);
      expect((yield* service.forDirectory(snapshot, "C:\\safe")).projectDiskId).toBe("42");
    }).pipe(
      Effect.provide(testLayer(() => Effect.die("No collector needed"), "win32", filesystem)),
    );
  },
);

const nativeOutput = {
  stdout: JSON.stringify({
    version: 2,
    sampledAt: 1000,
    bootTime: 10,
    disks: [],
    network: [{ id: "eth0", receivedBytes: 1000, transmittedBytes: 1000 }],
  }),
  stderr: "",
  code: ExitCode(0),
  timedOut: false,
  stdoutTruncated: false,
  stderrTruncated: false,
  stdoutInvalidUtf8: false,
  stderrInvalidUtf8: false,
};

it.effect(
  "reports collection failure explicitly and recovers without a bogus speed baseline",
  () => {
    let fail = true;
    const layer = testLayer((input) => {
      expect(input.timeout).toBe("2 seconds");
      expect(input.maxOutputBytes).toBe(256 * 1024);
      if (fail)
        return Effect.fail(
          new ProcessRunner.ProcessTimeoutError({
            command: "/monitor",
            argumentCount: 1,
            timeoutMs: 2000,
          }),
        );
      return Effect.succeed(nativeOutput);
    });
    return Effect.gen(function* () {
      const service = yield* HostMetrics.HostMetrics;
      const missing = yield* service.read;
      expect(missing.collectorStatus).toBe("unavailable");
      expect((yield* service.forDirectory(missing, "/network/work")).projectDiskId).toBeNull();
      fail = false;
      const recovered = yield* service.read;
      expect(recovered.collectorStatus).toBe("ready");
      expect(recovered.network).toBeNull();
      expect(recovered.networkStatus).toBe("sampling");
    }).pipe(Effect.provide(layer));
  },
);

it.effect("asks macOS about a volume once a minute, and again after a timeout or a swap", () => {
  const volume = (mountPoint: string) => ({
    id: "42",
    mountPoints: [mountPoint],
    totalBytes: 1000,
    availableBytes: 300,
    device: "/dev/disk4s1",
    canAggregate: false,
  });
  let metadata: Record<string, unknown> = {
    BusProtocol: "USB",
    APFSContainerReference: "disk4",
    APFSContainerSize: 1000,
    APFSContainerFree: 400,
  };
  let disks = [volume("/Volumes/First")];
  let timesOut = true;
  let queries = 0;
  const layer = testLayer((input) => {
    if (input.command === "/usr/sbin/diskutil") {
      queries++;
      if (timesOut)
        return Effect.fail(
          new ProcessRunner.ProcessTimeoutError({
            command: input.command,
            argumentCount: 3,
            timeoutMs: 1000,
          }),
        );
    }
    const sample = { version: 2, sampledAt: 1000, bootTime: 10, disks, network: null };
    const stdout = JSON.stringify(input.command === "/monitor" ? sample : metadata);
    return Effect.succeed({ ...nativeOutput, stdout });
  }, "darwin");
  return Effect.gen(function* () {
    const service = yield* HostMetrics.HostMetrics;
    expect((yield* service.read).diskTotal).toBeNull();
    timesOut = false;
    const total = { totalBytes: 1000, availableBytes: 400 };
    expect((yield* service.read).diskTotal).toEqual(total);
    expect(queries).toBe(2);

    yield* TestClock.adjust("59 seconds");
    expect((yield* service.read).diskTotal).toEqual(total);
    expect(queries).toBe(2);
    yield* TestClock.adjust("1 second");
    expect((yield* service.read).diskTotal).toEqual(total);
    expect(queries).toBe(3);

    disks = [volume("/Volumes/Second")];
    metadata = {};
    expect((yield* service.read).diskTotal).toBeNull();
    expect((yield* service.read).diskTotal).toBeNull();
    expect(queries).toBe(4);
  }).pipe(Effect.provide(layer));
});
