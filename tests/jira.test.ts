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

it("terminates a cyclic impact traversal without counting the root", async () => {
  const items = jira();
  items[3].fields.issuelinks.push({
    type: { name: "Blocks" },
    outwardIssue: { key: "A-1", id: "1" },
  });
  let calls = 0;
  const service = createService(active, async (q) => {
    if (q.kind === "issue") return response(items[0]);
    if (++calls > 2) throw Error("Repeated layer");
    return response({
      issues: calls === 1 ? items.slice(1, 3) : items.slice(3),
    });
  });
  expect(await service("getIssueImpact", scope)).toMatchObject({ count: 3 });
  expect(calls).toBe(2);
});

it("withholds partial results when downstream access disappears", async () => {
  const service = createService(active, async (q) =>
    q.kind === "issue" ? base(q) : response({ issues: [jira()[1]] }),
  );
  expect(await service("getIssueImpact", scope)).toEqual({
    error: "PARTIAL_FAILURE",
  });
});

it("recovers from transient throttling, then rejects a malformed page", async () => {
  let requests = 0;
  const result = await run(async (q) => {
    if (++requests === 1) return response({}, 429);
    return q.kind === "search" ? response({ issues: [null] }) : base(q);
  });
  expect(requests).toBe(4);
  expect(result).toEqual({ error: "PARTIAL_FAILURE" });
});

it("analyzes a 500-issue chain across five pages", async () => {
  const fields = jira()[0].fields;
  const issues = Array.from({ length: 500 }, (_, i) => ({
    id: String(i + 1),
    key: "T-" + (i + 1),
    fields: {
      ...fields,
      issuelinks:
        i === 499
          ? []
          : [
              {
                type: { name: "Blocks" },
                outwardIssue: { id: String(i + 2), key: "T-" + (i + 2) },
              },
            ],
    },
  }));
  const result = await run(async (q) => {
    if (q.kind !== "search") return base(q);
    const start = Number(q.token ?? 0);
    return response({
      issues: issues.slice(start, start + 100),
      nextPageToken: start < 400 ? String(start + 100) : undefined,
    });
  });
  expect(result).toMatchObject({ summary: { total: 500, blocked: 499 } });
  if (!("graph" in result)) throw Error("Missing graph");
  expect(result.graph.nodes[0].impact).toBe(499);
  expect(result.criticalPath?.keys).toHaveLength(500);
});

it("keeps concurrent issue requests isolated when one user loses access", async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const service = createService(active, async (q) => {
    if (q.kind !== "issue") throw Error("Unexpected traversal");
    if (q.issue === "1") {
      await pending;
      return response({ message: "private" }, 403);
    }
    return response({ id: "2", key: "B-1", fields: { issuelinks: [] } });
  });
  const denied = service("getIssueImpact", scope, { issue: { id: "2" } });
  const allowed = await service("getIssueImpact", { issue: { id: "2" } });
  release();
  expect(await denied).toEqual({ error: "FORBIDDEN" });
  expect(allowed).toEqual({ blockedBy: [], blocks: [], count: 0 });
});

it.each([
  [{ active: true }, true],
  [{ active: true, isActive: true }, true],
  [{ active: false, isActive: true }, false],
  [{ active: true, isActive: false }, false],
  [{ active: false }, false],
] as const)(
  "checks the Forge runtime flags %j before reading Jira",
  async (license, allowed) => {
    const send = vi.fn(async (q: Query) => base(q));
    const result = await createService(() => ({ license }), send)(
      "listVersions",
      scope,
      { active: true },
    );
    expect(send).toHaveBeenCalledTimes(allowed ? 1 : 0);
    expect(result).toEqual(
      allowed ? [{ id: "42", name: "Test" }] : { error: "LICENSE_REQUIRED" },
    );
  },
);
