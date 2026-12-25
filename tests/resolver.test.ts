import { vi, it, expect } from "vitest";
import { handler } from "../src";
import { jira } from "./fixtures/diamond";
const { requestJira, license } = vi.hoisted(() => ({
  requestJira: vi.fn(),
  license: { isActive: true },
}));
vi.mock("@forge/api", () => ({
  default: { asUser: () => ({ requestJira }) },
  getAppContext: () => ({ license }),
  route: (parts: TemplateStringsArray, ...args: string[]) =>
    String.raw(parts, ...args),
}));
const invoke = () =>
  handler({
    call: { functionKey: "analyzeRelease", payload: { versionId: "42" } },
    context: { extension: { project: { id: "21" } } },
  });
it("runs the Forge resolver with scoped routes and a fixed POST body", async () => {
  for (const body of [
    { startAt: 0, isLast: true, values: [{ name: "V", id: "42" }] },
    { serverTime: "2026-03-01T12:00:00Z" },
    { issues: jira() },
  ])
    requestJira.mockResolvedValueOnce({ status: 200, json: async () => body });
  expect(await invoke()).toMatchObject({ summary: { decision: "REVIEW" } });
  expect(requestJira.mock.calls.map((c) => c[0])).toEqual([
    "/rest/api/3/project/21/version?startAt=0&maxResults=100",
    "/rest/api/3/serverInfo",
    "/rest/api/3/search/jql",
  ]);
  expect(JSON.parse(requestJira.mock.calls[2][1].body).jql).toBe(
    "project = 21 AND fixVersion = 42",
  );
});
it("blocks inactive licenses and logs only code, duration and reference", async () => {
  license.isActive = false;
  requestJira.mockClear();
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(await invoke()).toEqual({ error: "LICENSE_REQUIRED" });
    expect(requestJira).not.toHaveBeenCalled();
    expect(Object.keys(JSON.parse(log.mock.calls[0][0])).sort()).toEqual([
      "code",
      "id",
      "ms",
    ]);
  } finally {
    log.mockRestore();
    license.isActive = true;
  }
});
