import { z } from "zod";
import { AppError, requireLicense } from "../licensing";
import { analyze, type Issue } from "../domain/analyze";
import type { Edge } from "../domain/graph";

const id = z.string().regex(/^[1-9]\d{0,18}$/);
const key = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*-\d+$/);
const ref = z.object({ id, key });
const relation = z.object({
  type: z.object({ name: z.string() }),
  inwardIssue: ref.optional(),
  outwardIssue: ref.optional(),
});
const linked = ref.extend({
  fields: z.object({ issuelinks: z.array(relation) }),
});
const record = ref.extend({
  fields: linked.shape.fields.extend({
    summary: z.string(),
    status: z.object({ statusCategory: z.object({ key: z.string().min(1) }) }),
    priority: z.object({ name: z.string() }).nullish(),
    duedate: z.iso.date().nullish(),
    timeestimate: z.number().nonnegative().nullish(),
  }),
});
const version = z.object({
  id,
  name: z.string(),
  releaseDate: z.string().optional(),
});
export type Version = z.infer<typeof version>;
export type Query =
  | { kind: "versions"; project: string; start: number }
  | { kind: "search"; jql: string; token?: string; linksOnly?: boolean }
  | { kind: "issue"; issue: string }
  | { kind: "date" };
type ResponseLike = {
  status: number;
  headers: { get: (s: string) => string | null };
  json: () => Promise<unknown>;
};
export type Send = (q: Query) => Promise<ResponseLike>;
export type Scope = { project?: { id?: string }; issue?: { id?: string } };
export type Action =
  "getEntitlement" | "listVersions" | "analyzeRelease" | "getIssueImpact";
function fail(code: string): never {
  throw new AppError(code);
}
function blocking(item: z.infer<typeof linked>) {
  return item.fields.issuelinks
    .filter((l) => l.type.name.toLowerCase() === "blocks")
    .map((l) => {
      if (!!l.inwardIssue === !!l.outwardIssue) fail("PARTIAL_FAILURE");
      return {
        inward: !!l.inwardIssue,
        other: (l.inwardIssue ?? l.outwardIssue)!,
      };
    });
}
function normalize(item: z.infer<typeof record>): Issue {
  const { key, fields: f } = item;
  return {
    key,
    summary: f.summary,
    priority: f.priority?.name ?? "",
    done: f.status.statusCategory.key === "done",
    due: f.duedate ?? null,
    seconds: f.timeestimate ?? null,
    links: blocking(item).map(({ inward, other }): Edge =>
      inward ? [other.key, key] : [key, other.key],
    ),
  };
}

export function createService(
  read: Parameters<typeof requireLicense>[0],
  send: Send,
) {
  return async (action: Action, scope: Scope, payload: unknown = {}) => {
    const deadline = Date.now() + 20000;
    async function request(q: Query): Promise<unknown> {
      for (let attempt = 0; ; attempt++) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) fail("TIMEOUT");
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new AppError("TIMEOUT")),
              remaining,
            );
          });
          const response = await Promise.race([send(q), timeout]);
          if (response.status === 429) {
            const delay =
              1000 * Number(response.headers.get("Retry-After") ?? 1);
            if (
              attempt >= 2 ||
              !Number.isFinite(delay) ||
              delay < 0 ||
              delay > 4000 ||
              Date.now() + delay >= deadline
            )
              fail("RATE_LIMITED");
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          }
          if (response.status === 401) fail("UNAUTHORIZED");
          if (response.status === 403) fail("FORBIDDEN");
          if (response.status !== 200) fail("PARTIAL_FAILURE");
          return await Promise.race([response.json(), timeout]);
        } finally {
          clearTimeout(timer);
        }
      }
    }
    async function versions(project: string) {
      const result: Version[] = [];
      const seen = new Set<string>();
      for (;;) {
        const page = z
          .object({
            values: z.array(version),
            isLast: z.boolean(),
            startAt: z.number(),
          })
          .parse(
            await request({ kind: "versions", project, start: result.length }),
          );
        if (
          page.startAt !== result.length ||
          (!page.isLast && !page.values.length)
        )
          fail("REPEATED_CURSOR");
        for (const v of page.values) {
          if (seen.has(v.id)) fail("REPEATED_CURSOR");
          seen.add(v.id);
          result.push(v);
        }
        if (page.isLast) return result;
      }
    }
    async function* search(jql: string, linksOnly = false) {
      const seen = new Set<string>();
      let token: string | undefined;
      do {
        const raw: unknown = await request({
          kind: "search",
          jql,
          token,
          linksOnly,
        });
        const page = z
          .object({
            issues: z.array(z.unknown()),
            nextPageToken: z.string().min(1).optional(),
            isLast: z.boolean().optional(),
          })
          .parse(raw);
        yield* page.issues;
        token = page.nextPageToken;
        if (!token && page.isLast === false) fail("PARTIAL_FAILURE");
        if (token && seen.has(token)) fail("REPEATED_CURSOR");
        if (token) seen.add(token);
      } while (token);
    }
    async function impact(issue: string) {
      const root = linked.parse(await request({ kind: "issue", issue }));
      const upstream = new Map<string, string>(),
        direct = new Map<string, string>(),
        visited = new Set([root.id]);
      for (const { inward, other } of blocking(root))
        (inward ? upstream : direct).set(other.id, other.key);
      // Batch each breadth-first layer. Never follow arbitrary keys from the client.
      let layer = [root];
      while (layer.length) {
        const pending: string[] = [];
        for (const item of layer)
          for (const { inward, other } of blocking(item))
            if (!inward && !visited.has(other.id)) {
              visited.add(other.id);
              pending.push(other.id);
            }
        layer = [];
        if (visited.size > 500)
          return {
            blockedBy: [...upstream.values()],
            blocks: [...direct.values()],
            count: null,
          };
        const ids = pending;
        for (let i = 0; i < ids.length; i += 100) {
          const batch = new Set(ids.slice(i, i + 100));
          for await (const data of search(
            "id in (" + [...batch].join(",") + ")",
            true,
          )) {
            const next = linked.parse(data);
            if (batch.delete(next.id)) layer.push(next);
          }
          if (batch.size) fail("PARTIAL_FAILURE");
        }
      }
      return {
        blockedBy: [...upstream.values()],
        blocks: [...direct.values()],
        count: visited.size - 1,
      };
    }
    try {
      requireLicense(read);
      if (action === "getEntitlement") return { active: true };
      if (action === "getIssueImpact")
        return await impact(id.parse(scope.issue?.id));
      const project = id.parse(scope.project?.id);
      if (action === "listVersions") return await versions(project);
      const input = z.strictObject({ versionId: id }).safeParse(payload);
      if (!input.success) fail("INVALID_VERSION");
      const { versionId } = input.data;
      if (!(await versions(project)).some((v) => v.id === versionId))
        fail("INVALID_VERSION");
      const { serverTime } = z
        .object({ serverTime: z.string() })
        .parse(await request({ kind: "date" }));
      const today = z.iso.date().parse(serverTime.slice(0, 10));
      const issues: Issue[] = [],
        seen = new Set<string>();
      for await (const data of search(
        "project = " + project + " AND fixVersion = " + versionId,
      )) {
        if (issues.length === 500)
          return analyze(issues, today, [
            "Limit reached. Narrow this version to 500 visible issues.",
          ]);
        const item = record.parse(data);
        if (seen.has(item.id)) fail("REPEATED_CURSOR");
        seen.add(item.id);
        issues.push(normalize(item));
      }
      return analyze(issues, today);
    } catch (err) {
      return {
        error: err instanceof AppError ? err.message : "PARTIAL_FAILURE",
      };
    }
  };
}
