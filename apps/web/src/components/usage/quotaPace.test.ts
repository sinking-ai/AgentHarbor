import { expect, it } from "vite-plus/test";

import { quotaPace } from "./quotaPace";

const HOUR = 3_600_000;
const start = Date.parse("2026-12-24T00:00:00Z");
const row = (usedPercent: number) => ({
  usedPercent,
  windowDurationMins: 300,
  resetsAt: new Date(start + 5 * HOUR).toISOString(),
});

it("projects when a fast window runs out", () => {
  const now = start + 2 * HOUR;
  expect(quotaPace(row(80), now, now)).toEqual({ elapsedPercent: 40, runsOutInMs: HOUR / 2 });
});

it("measures the rate when the usage was read, not now", () => {
  expect(quotaPace(row(50), start + HOUR, start + 1.5 * HOUR)?.runsOutInMs).toBe(HOUR / 2);
});

it("stays quiet when the quota lasts or nearly lasts, is spent, has barely started or the forecast has passed", () => {
  const now = start + 2 * HOUR;
  for (const used of [0, 9, 40, 43, 100])
    expect(quotaPace(row(used), now, now)?.runsOutInMs).toBeNull();
  const early = start + 0.1 * HOUR;
  expect(quotaPace(row(50), early, early)?.runsOutInMs).toBeNull();
  expect(quotaPace(row(90), start + HOUR, now)?.runsOutInMs).toBeNull();
});

it("has no pace without a length, a reset or a window that contains now", () => {
  expect(quotaPace({ usedPercent: 50, windowDurationMins: 300 }, start, start)).toBeNull();
  expect(quotaPace({ usedPercent: 50, resetsAt: row(1).resetsAt }, start, start)).toBeNull();
  expect(quotaPace(row(50), start, start + 6 * HOUR)).toBeNull();
});
