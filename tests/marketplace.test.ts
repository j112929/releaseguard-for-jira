import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { it, expect } from "vitest";

const manifest = parse(readFileSync("manifest.yml", "utf8"));
it("keeps the reviewed read-only Jira scope and CSS-only CSP exception", () => {
  expect(manifest.permissions).toEqual({
    scopes: ["read:jira-work"],
    content: { styles: ["unsafe-inline"] },
  });
  expect(manifest.remotes).toBeUndefined();
  expect(Object.keys(manifest.modules).sort()).toEqual([
    "function",
    "jira:issuePanel",
    "jira:projectPage",
  ]);
  expect(manifest.app.licensing.enabled).toBe(true);
});
it("keeps Marketplace media at the upload dimensions", () => {
  for (const name of ["icon", "overview", "dependencies", "risk", "impact"]) {
    for (const suffix of name === "icon" ? [""] : ["", "-detail"]) {
      const png = readFileSync("docs/media/" + name + suffix + ".png");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(
        name === "icon" ? [144, 144] : suffix ? [580, 330] : [1840, 900],
      );
    }
  }
});
