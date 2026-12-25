import { it, expect, vi } from "vitest";
import { createService, type Send, type Query } from "../src/jira/service";
import { jira } from "./fixtures/diamond";
const active = () => ({ license: { isActive: true, isEvaluation: true } });
const scope = { project: { id: "21" }, issue: { id: "1" } },
  payload = { versionId: "42" };
function response(body: unknown, status = 200, delay = "0") {
  return { status, headers: { get: () => delay }, json: async () => body };
}
const base = (q: Query) => {
  if (q.kind === "versions")
    return response({
      values: [{ id: "42", name: "Test" }],
      startAt: 0,
      isLast: true,
    });
  if (q.kind === "date")
    return response({ serverTime: "2026-03-01T12:00:00+0000" });
  if (q.kind === "issue") return response(jira()[0]);
  return response({ issues: jira() });
};
const run = (send: Send) =>
  createService(active, send)("analyzeRelease", scope, payload);
it.each([
  "getEntitlement",
  "listVersions",
  "getIssueImpact",
  "analyzeRelease",
] as const)("rejects %s before any Jira access", async (action) => {
  const send = vi.fn(async () => response({}));
  for (const reader of [
    () => ({}),
    () => ({ license: { isActive: false } }),
    () => {
      throw Error("secret");
    },
  ]) {
    const result = await createService(reader, send)(action, scope, {
      plan: "active",
    });
    expect(result).toMatchObject({
      error: expect.stringMatching(/^LICENSE_(REQUIRED|UNAVAILABLE)$/),
    });
  }
  expect(send).not.toHaveBeenCalled();
});
it("does not disclose license metadata", async () =>
  expect(
    await createService(active, async (q) => base(q))("getEntitlement", scope),
  ).toEqual({ active: true }));
it.each(["999", "42 OR 1=1", 42])(
  "rejects forged version %s",
  async (versionId) => {
    const send = vi.fn(async (q: Query) => base(q));
    expect(
      await createService(active, send)("analyzeRelease", scope, { versionId }),
    ).toEqual({ error: "INVALID_VERSION" });
    expect(send.mock.calls.every(([q]) => q.kind === "versions")).toBe(true);
  },
);
it("paginates both APIs, ignores unrelated links and deduplicates both ends", async () => {
  const items = jira();
  items[0].fields.issuelinks.push({
    type: { name: "Relates" },
    inwardIssue: { key: "D-1", id: "4" },
  });
  const queries: Query[] = [];
  const result = await run(async (q) => {
    queries.push(q);
    if (q.kind === "versions")
      return q.start === 0
        ? response({
            values: [{ id: "1", name: "old" }],
            startAt: 0,
            isLast: false,
          })
        : response({
            values: [{ id: "42", name: "current" }],
            startAt: 1,
            isLast: true,
          });
    if (q.kind === "search")
      return q.token
        ? response({ issues: items.slice(2) })
        : response({ issues: items.slice(0, 2), nextPageToken: "next" });
    return base(q);
  });
  expect(queries.at(-1)).toMatchObject({
    jql: "project = 21 AND fixVersion = 42",
    token: "next",
  });
  expect(result).toMatchObject({
    risk: { score: 30 },
    graph: { edges: expect.any(Array) },
    criticalPath: { keys: ["A-1", "C-1", "D-1"] },
  });
  if ("graph" in result) expect(result.graph.edges).toHaveLength(4);
});
it("isolates users on successive requests", async () => {
  let restricted = false;
  const service = createService(active, async (q) =>
    restricted && q.kind === "search"
      ? response({ issues: [jira()[3]] })
      : base(q),
  );
  expect(await service("analyzeRelease", scope, payload)).toMatchObject({
    summary: { total: 4 },
  });
  restricted = true;
  const second = await service("analyzeRelease", scope, payload);
  expect(second).toMatchObject({ summary: { total: 1 } });
  expect(JSON.stringify(second)).not.toContain("A-1");
});
it("BFS follows links once through a diamond", async () => {
  const service = createService(active, async (q) =>
    q.kind === "search"
      ? response({ issues: jira().filter((n) => q.jql.includes(n.id)) })
      : base(q),
  );
  expect(await service("getIssueImpact", scope)).toEqual({
    blockedBy: [],
    blocks: ["B-1", "C-1"],
    count: 3,
  });
});
it.each([
  [401, "UNAUTHORIZED"],
  [403, "FORBIDDEN"],
  [500, "PARTIAL_FAILURE"],
  [429, "RATE_LIMITED"],
] as const)("handles %i", async (status, error) => {
  const send = vi.fn(async () => response({}, status));
  expect(await run(send)).toEqual({ error });
  expect(send).toHaveBeenCalledTimes(status === 429 ? 3 : 1);
});
it("declines excessive Retry-After", async () =>
  expect(await run(async () => response({}, 429, "60"))).toEqual({
    error: "RATE_LIMITED",
  }));
it("times out a stalled request", async () => {
  vi.useFakeTimers();
  try {
    const result = run(() => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(20001);
    expect(await result).toEqual({ error: "TIMEOUT" });
  } finally {
    vi.useRealTimers();
  }
});
it("rejects repeated cursors", async () =>
  expect(
    await run(async (q) =>
      q.kind === "search"
        ? response({ issues: [], nextPageToken: "a" })
        : base(q),
    ),
  ).toEqual({ error: "REPEATED_CURSOR" }));
it("limits to 500", async () => {
  const item = jira()[3];
  const issues = Array.from({ length: 501 }, (_, i) => ({
    ...item,
    key: "T-" + (i + 1),
    id: String(i + 1),
  }));
  expect(
    await run(async (q) =>
      q.kind === "search" ? response({ issues }) : base(q),
    ),
  ).toMatchObject({
    summary: { total: 500, decision: "INCOMPLETE" },
    criticalPath: null,
  });
});
