import { build } from "esbuild";
import { readFile, readdir } from "node:fs/promises";
import { validate } from "@forge/manifest";
import { parse } from "yaml";
const manifest = parse(await readFile("manifest.yml", "utf8"));
const result = await validate();
const errors = result.errors.filter(
  (e) =>
    !(
      manifest.app.id === undefined &&
      e.message === "app must have required property 'id'"
    ),
);
if (errors.length) throw Error(JSON.stringify(errors));
if (!manifest.app.id)
  console.warn(
    "Unregistered manifest. Run npm run init:forge before Forge lint.",
  );
await build({
  entryPoints: ["src/index.ts"],
  platform: "node",
  target: "node24",
  bundle: true,
  write: false,
});
const dir = "static/frontend/dist";
for (const file of await readdir(dir, { recursive: true })) {
  if (
    file.includes("mock") ||
    (/\.(js|html)$/.test(file) &&
      /Fixture milestone|mock\.tsx|\?inactive|tests\/fixtures/.test(
        await readFile(dir + "/" + file, "utf8"),
      ))
  )
    throw Error("Test asset in release: " + file);
}
