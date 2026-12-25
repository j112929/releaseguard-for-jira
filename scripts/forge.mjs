import { parseDocument } from "yaml";
import { readFileSync, writeFileSync } from "node:fs";
const [, , cmd, file] = process.argv;
function id(doc) {
  const value = doc.getIn(["app", "id"]);
  if (value === undefined) return "";
  if (
    typeof value !== "string" ||
    !/^ari:cloud:ecosystem::app\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(
      value,
    )
  )
    throw Error("Invalid app ID");
  return value;
}
function read(path) {
  const doc = parseDocument(readFileSync(path, "utf8"));
  if (doc.errors.length) throw Error("Invalid manifest");
  return doc;
}
if (cmd === "id") console.log(id(read("manifest.yml")));
else if (cmd === "merge") {
  const local = read("manifest.yml"),
    template = read(file);
  if (id(local) || !id(template))
    throw Error("Refusing to replace an app ID or import a missing ID");
  local.setIn(["app", "id"], id(template));
  writeFileSync("manifest.yml", String(local));
} else {
  const input = readFileSync(0, "utf8");
  if (cmd === "logs") {
    const codes =
      input.match(
        /LICENSE_REQUIRED|LICENSE_UNAVAILABLE|PARTIAL_FAILURE|RATE_LIMITED|TIMEOUT|UNAUTHORIZED|FORBIDDEN|REPEATED_CURSOR|INVALID_VERSION/g,
      ) ?? [];
    console.log(
      "Recent ReleaseGuard errors:",
      codes.length ? codes.join(", ") : "none observed",
    );
  } else {
    const rows = JSON.parse(input);
    if (!Array.isArray(rows)) throw Error("Unexpected Forge JSON");
    if (cmd === "installed") {
      const found = rows.find(
        (row) =>
          row.environment === "development" &&
          row.site === process.env.JIRA_SITE &&
          /\bjira\b/i.test(row.product),
      );
      if (found)
        console.error(
          "Development installation:",
          found.status,
          found.majorVersion,
        );
      console.log(found ? "yes" : "no");
    } else if (cmd === "version") {
      const latest = rows
        .filter((r) => ["Success", "DONE"].includes(r.status))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
      if (!latest?.majorVersion) throw Error("No successful deployment found");
      console.log(
        "major=" + latest.majorVersion,
        "build=" + latest.buildTag,
        "at=" + latest.createdAt,
      );
    } else throw Error("Unexpected operation");
  }
}
