import { EnvironmentId } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Atom, AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";
import { EnvironmentRegistry } from "../connection/registry.ts";
import { createLocalUsageAtoms } from "./localUsage.ts";

/** Collects at once what only a family refers to. The registry holds a mounted atom, but no function. */
class EagerWeakRef<T extends object> {
  readonly target: T | undefined;
  constructor(target: T) {
    this.target = typeof target === "function" ? undefined : target;
  }
  deref() {
    return this.target;
  }
}

it("finds a running scan again after garbage collection, so a report is read once", () => {
  vi.stubGlobal("WeakRef", EagerWeakRef);
  using _restore = { [Symbol.dispose]: () => void vi.unstubAllGlobals() };
  const registry = AtomRegistry.make();
  const usage = createLocalUsageAtoms(
    Atom.runtime(Layer.effect(EnvironmentRegistry, Effect.never)),
  );
  const id = EnvironmentId.make("local");
  const scan = usage.scanAtom(id, 0);
  const stop = registry.mount(scan);
  try {
    expect(usage.scanAtom(id, 0) === scan).toBe(true);
    expect(usage.scanAtom(id, 1) === scan).toBe(false);
  } finally {
    stop();
    registry.dispose();
  }
});
