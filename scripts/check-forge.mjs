import { parse } from "yaml";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const store = new URL("../tools/forge/node_modules/.pnpm/", import.meta.url);
const require = createRequire(import.meta.url);
// Exercise the CLI's actual transitive packages, including duplicate versions.
function packages(name) {
  const lock = parse(readFileSync(new URL("lock.yaml", store), "utf8"));
  const matches = Object.keys(lock.packages).filter((dir) =>
    dir.startsWith(name + "@"),
  );
  assert.ok(matches.length, "Review Forge dependency change for " + name);
  return matches.map((dir) =>
    require(fileURLToPath(new URL(dir + "/node_modules/" + name, store))),
  );
}
for (const RenderKid of packages("renderkid"))
  assert.match(new RenderKid().render("<b>OK</b>"), /OK/);
for (const sockjs of packages("sockjs")) assert.ok(sockjs.createServer());
for (const ts of packages("typescript"))
  assert.equal(typeof ts.readConfigFile, "function");
