import { mount } from "./App";
import { diamond } from "../../tests/fixtures/diamond";
import { analyze } from "../../src/domain/analyze";
const mode = new URLSearchParams(location.search);
mount(
  async () => mode.has("panel"),
  async (action, input) => {
    if (mode.has("inactive")) return { error: "LICENSE_REQUIRED" };
    switch (action) {
      case "getEntitlement":
        return { active: true };
      case "getIssueImpact":
        return { blockedBy: ["A"], blocks: ["D"], count: 1 };
      case "listVersions":
        return [
          { id: "1", name: "Fixture milestone" },
          { id: "2", name: "Cycle" },
        ];
      case "analyzeRelease": {
        const issues = structuredClone(diamond);
        if (input?.versionId === "2") issues[3].links.push(["D", "A"]);
        return analyze(issues, "2026-03-01");
      }
    }
  },
  (key) => (location.hash = key),
);
