import Resolver from "@forge/resolver";
import api, { getAppContext, route } from "@forge/api";
import { createService, type Send } from "./jira/service";
const send: Send = (q) => {
  const jira = api.asUser();
  switch (q.kind) {
    case "date":
      return jira.requestJira(route`/rest/api/3/serverInfo`);
    case "versions":
      return jira.requestJira(
        route`/rest/api/3/project/${q.project}/version?startAt=${q.start}&maxResults=100`,
      );
    case "issue":
      return jira.requestJira(
        route`/rest/api/3/issue/${q.issue}?fields=issuelinks`,
      );
    case "search":
      return jira.requestJira(route`/rest/api/3/search/jql`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jql: q.jql,
          nextPageToken: q.token,
          maxResults: 100,
          fields: q.linksOnly
            ? ["issuelinks"]
            : [
                "summary",
                "priority",
                "status",
                "issuelinks",
                "duedate",
                "timeestimate",
              ],
        }),
      });
  }
};
const service = createService(getAppContext, send);
const resolver = new Resolver();
for (const action of [
  "getEntitlement",
  "listVersions",
  "analyzeRelease",
  "getIssueImpact",
] as const) {
  resolver.define(action, async ({ context, payload }) => {
    const start = Date.now();
    const result = await service(action, context.extension ?? {}, payload);
    if ("error" in result)
      console.warn(
        JSON.stringify({
          code: result.error,
          ms: Date.now() - start,
          id: crypto.randomUUID(),
        }),
      );
    return result;
  });
}
export const handler = resolver.getDefinitions();
