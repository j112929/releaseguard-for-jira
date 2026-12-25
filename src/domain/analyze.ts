import {
  adjacency,
  components,
  critical,
  downstream,
  type Edge,
} from "./graph";
import { priorities } from "./priorities";
export type Issue = {
  key: string;
  summary: string;
  done: boolean;
  priority: string;
  due: string | null;
  seconds: number | null;
  links: Edge[];
};
export function band(score: number) {
  return score >= 75
    ? "NO-GO"
    : score >= 50
      ? "HOLD"
      : score >= 25
        ? "REVIEW"
        : "GO";
}
export function analyze(
  issues: Issue[],
  today: string,
  warnings: string[] = [],
) {
  const keys = issues.map((i) => i.key),
    open = issues.filter((i) => !i.done),
    pending = open.map((i) => i.key);
  const links = issues.flatMap((i) => i.links);
  const full = adjacency(keys, links),
    adj = adjacency(pending, links),
    parents = adjacency(pending, links, true);
  const edges = Array.from(full, ([a, set]) =>
    Array.from(set, (b) => [a, b] as Edge),
  ).flat();
  const { cycles, order } = components(adj);
  const criticalPath =
    cycles.length || !open.length || warnings.length
      ? null
      : critical(adj, order, new Map(open.map((i) => [i.key, i.seconds])));
  const outside = new Set(
    links.filter(([a, b]) => !full.has(a) && parents.has(b)).map(([, b]) => b),
  );
  const excluded = links.some(([a, b]) => !full.has(a) || !full.has(b));
  const nodes = issues.map(
    ({ key, summary, done, priority, due, seconds }) => ({
      key,
      summary,
      done,
      due,
      seconds,
      level: Object.hasOwn(priorities, priority) ? priorities[priority] : null,
      impact: downstream(full, key).length,
      external: outside.has(key),
    }),
  );
  const unknown = nodes.filter((n) => !n.level).map((n) => n.key);
  const missing = [...warnings];
  if (!keys.length && !missing.length)
    missing.push("No visible issues in this version.");
  if (unknown.length)
    missing.push("Priority not configured for " + unknown.join(", ") + ".");
  if (outside.size)
    missing.push(
      "Unverified external prerequisites for " + [...outside].join(", ") + ".",
    );
  const p0 = nodes.filter((n) => !n.done && n.level === "P0").map((n) => n.key);
  const p1 = nodes.filter((n) => !n.done && n.level === "P1").map((n) => n.key);
  const blocked = pending.filter((k) => parents.get(k)!.size);
  const overdue = open.filter((i) => i.due && i.due < today).map((i) => i.key);
  const total = keys.length,
    den = total || 1;
  const factors = [
    {
      reason: "Open P0",
      points: Math.min(25, p0.length * 25),
      keys: p0,
      action: "Resolve release stoppers",
    },
    {
      reason: "Open P1",
      points: Math.min(15, p1.length * 5),
      keys: p1,
      action: "Triage high priorities",
    },
    {
      reason: "Blocked",
      points: (20 * blocked.length) / den,
      keys: blocked,
      action: "Clear open prerequisites",
    },
    {
      reason: "Overdue",
      points: (15 * overdue.length) / den,
      keys: overdue,
      action: "Review missed dates",
    },
    {
      reason: "Unfinished",
      points: (15 * pending.length) / den,
      keys: pending,
      action: "Confirm remaining work",
    },
    {
      reason: "Cycles",
      points: Math.min(10, 10 * cycles.length),
      keys: cycles.flat(),
      action: "Break circular dependencies",
    },
  ];
  const score = Math.round(factors.reduce((sum, f) => sum + f.points, 0));
  const decision =
    p0.length || cycles.length
      ? "NO-GO"
      : missing.length
        ? "INCOMPLETE"
        : band(score);
  const reason = p0.length
    ? "Open P0 issue"
    : cycles.length
      ? "Circular dependency"
      : (missing[0] ??
        (score
          ? "Largest factor · " +
            [...factors].sort((a, b) => b.points - a.points)[0].reason
          : "No risk points"));
  return {
    summary: {
      total,
      blocked: blocked.length,
      overdue: overdue.length,
      open: pending.length,
      decision,
      reason,
    },
    graph: { nodes, edges },
    cycles,
    criticalPath,
    risk: { score, factors },
    coverage: { dated: issues.filter((i) => i.due).length, total, today },
    warnings: [
      ...missing,
      ...(excluded ? ["Links outside this version are excluded."] : []),
    ],
  };
}
export type Analysis = ReturnType<typeof analyze>;
