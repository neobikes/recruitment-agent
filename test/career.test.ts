import assert from "node:assert/strict";
import { test } from "node:test";
import { careerScale } from "../lib/career.ts";

test("every entry of a career is drawn on one scale, from the first year to today", () => {
  const { ticks, bars } = careerScale(
    [
      { spans: [{ from: "2000", to: "2010" }] },
      { spans: [{ from: "2010", to: "2015-07", isOutlined: true }, { from: "2015-07", to: null }] },
      { spans: [{ from: "2020-01", to: null }] },
    ],
    new Date("2020-01-01T12:00:00Z"),
  );
  assert.deepEqual(ticks.map(({ year, x }) => [year, x]), [[2000, 0], [2005, 25], [2010, 50], [2015, 75], [2020, 100]]);
  assert.deepEqual(bars, [
    [{ x: 0, width: 50, isOutlined: false }],
    // July is the middle of its year.
    [{ x: 50, width: 27.5, isOutlined: true }, { x: 77.5, width: 22.5, isOutlined: false }],
    // What has just begun is still seen.
    [{ x: 99, width: 1, isOutlined: false }],
  ]);
});
