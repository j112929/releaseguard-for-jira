import { execFileSync, spawnSync } from "node:child_process";
import { expect, it } from "vitest";
const site = "rg-dev.atlassian.net";
const parse = (cmd: string, rows: unknown[]) =>
  execFileSync(process.execPath, ["scripts/forge.mjs", cmd], {
    env: { ...process.env, JIRA_SITE: site },
    input: JSON.stringify(rows),
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
it.each([
  "",
  "https://rg-dev.atlassian.net",
  "rg-dev.atlassian.net/x",
  "rg-dev.atlassian.net.evil.com",
])("rejects unsafe or missing host %s", (host) => {
  const result = spawnSync("bash", ["scripts/forge.sh", "development"], {
    env: { ...process.env, JIRA_SITE: host },
  });
  expect(result.status).toBe(2);
  expect(result.stderr.toString()).toContain("bare Jira Cloud hostname");
});
it("requires the correct site, environment and product", () => {
  const row = { site, environment: "development", product: "Jira" };
  const elsewhere = [
    { ...row, site: "elsewhere.atlassian.net" },
    { ...row, environment: "production" },
    { ...row, product: "Confluence" },
  ];
  expect(parse("installed", elsewhere)).toBe("no");
  expect(parse("installed", [row, ...elsewhere])).toBe("yes");
});
it("records the latest successful deployment", () => {
  const row = {
    majorVersion: "1",
    createdAt: "2026-03-01",
    buildTag: "a",
    status: "Success",
  };
  expect(
    parse("version", [
      row,
      { ...row, createdAt: "2026-03-03", status: "Failed" },
      { ...row, createdAt: "2026-03-02", buildTag: "b" },
    ]),
  ).toContain("build=b");
});
