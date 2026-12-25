import { it, expect } from "vitest";
import { analyze, band } from "../src/domain/analyze";
import { diamond } from "./fixtures/diamond";
const date = "2026-03-01";
it("acceptance diamond, critical time and unique reach", () => {
  const r = analyze(diamond, date);
  expect(r.criticalPath).toEqual({
    keys: ["A", "C", "D"],
    value: 28800,
    unit: "seconds",
  });
  expect(r.graph.nodes[0].impact).toBe(3);
  expect(r.summary).toMatchObject({ decision: "REVIEW", blocked: 3, total: 4 });
  expect(r.risk.score).toBe(30);
});
it("collapses a cycle and disables duration", () => {
  const copy = structuredClone(diamond);
  copy[3].links.push(["D", "A"]);
  const r = analyze(copy, date);
  expect(r.cycles).toEqual([["A", "B", "C", "D"]]);
  expect(r.criticalPath).toBeNull();
  expect(r.summary.decision).toBe("NO-GO");
});
it("includes self loops only while unfinished", () => {
  const copy = structuredClone(diamond);
  copy[0].links.push(["A", "A"]);
  expect(analyze(copy, date).cycles).toEqual([["A"]]);
  copy[0].done = true;
  expect(analyze(copy, date).summary.blocked).toBe(1);
  expect(analyze(copy, date).cycles).toEqual([]);
});
it("P0 overrides score and incomplete coverage", () => {
  const r = analyze([{ ...diamond[0], priority: "Highest" }], date, [
    "Partial",
  ]);
  expect(r.summary.decision).toBe("NO-GO");
  expect(r.risk.score).toBe(40);
});
it("empty never GO", () =>
  expect(analyze([], date).summary.decision).toBe("INCOMPLETE"));
it("all done", () =>
  expect(
    analyze(
      diamond.map((i) => ({ ...i, done: true })),
      date,
    ).summary.decision,
  ).toBe("GO"));
it("falls back to chain length", () =>
  expect(
    analyze(
      diamond.map((i) => ({ ...i, seconds: null })),
      date,
    ).criticalPath,
  ).toMatchObject({ unit: "tasks", value: 3 }));
it("counts only earlier dates and caps P1", () => {
  const r = analyze(
    diamond.map((i, n) => ({
      ...i,
      priority: "High",
      due: [null, date, "2026-02-28", null][n],
    })),
    date,
  );
  expect(r.coverage.dated).toBe(2);
  expect(r.summary.overdue).toBe(1);
  expect(r.risk.score).toBe(49);
});
it("excludes external keys and withholds GO", () => {
  const r = analyze([{ ...diamond[3], links: [["PRIVATE", "D"]] }], date);
  expect(r.summary.decision).toBe("INCOMPLETE");
  expect(JSON.stringify(r)).not.toContain("PRIVATE");
});
it("unmapped priority", () =>
  expect(
    analyze([{ ...diamond[3], priority: "Custom" }], date).summary.decision,
  ).toBe("INCOMPLETE"));
it.each([
  [24, "GO"],
  [25, "REVIEW"],
  [49, "REVIEW"],
  [50, "HOLD"],
  [74, "HOLD"],
  [75, "NO-GO"],
] as const)("score %i", (score, decision) =>
  expect(band(score)).toBe(decision),
);
