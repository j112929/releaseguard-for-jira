import type { Issue } from "../../src/domain/analyze";
export const diamond: Issue[] = ["A", "B", "C", "D"].map((key, i) => ({
  key,
  summary: "Fixture milestone " + key,
  done: false,
  priority: "Medium",
  due: null,
  seconds: [2, 3, 5, 1][i] * 3600,
  links:
    i === 0
      ? [
          ["A", "B"],
          ["A", "C"],
        ]
      : i === 3
        ? []
        : [[key, "D"]],
}));
export function jira() {
  return diamond.map((n, i) => ({
    id: String(i + 1),
    key: n.key + "-1",
    fields: {
      summary: n.summary,
      status: { statusCategory: { key: "new" } },
      priority: { name: n.priority },
      timeestimate: n.seconds,
      issuelinks: diamond
        .flatMap((v) => v.links)
        .filter((pair) => pair.includes(n.key))
        .map(([a, b]) => {
          const other = a === n.key ? b : a;
          return {
            type: { name: "Blocks" },
            [a === n.key ? "outwardIssue" : "inwardIssue"]: {
              key: other + "-1",
              id: String(other.charCodeAt(0) - 64),
            },
          };
        }),
    },
  }));
}
