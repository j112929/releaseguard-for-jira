import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  root: "static/frontend",
  server: { port: 0 },
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const url = server.resolvedUrls.local[0] + "mock.html";
  const see = (text) => p.getByText(text, { exact: false }).first().waitFor();
  await p.goto(url);
  await see("8 hours");
  await see("30 / 100");
  await see("REVIEW");
  await p.getByText("Refresh").click();
  await see("8 hours");
  await p.getByText("Dependencies", { exact: true }).click();
  await p.locator(".react-flow__node").first().waitFor();
  assert.equal(await p.locator(".react-flow__node").count(), 4);
  await p.getByText("Trace B").click();
  await see("Upstream");
  await see("Downstream");
  await p.locator("table .link").first().click();
  assert.equal(new URL(p.url()).hash, "#A");
  await p.getByText("Release Risk", { exact: true }).click();
  await see("Clear open prerequisites");
  await p.selectOption("select", "2");
  await see("NO-GO");
  await see("Unavailable until cycles");
  await p.setViewportSize({ width: 280, height: 560 });
  await p.goto(url + "?panel");
  await see("Visible downstream");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  for (const mode of ["?inactive", "?panel&inactive"]) {
    await p.goto(url + mode);
    await see("start a trial");
    assert.equal(
      await p.locator("button,select,table,.react-flow__node").count(),
      0,
    );
  }
  assert.deepEqual(errors, []);
  console.log("Browser smoke passed: dashboard, issue panel, inactive license");
} finally {
  await browser?.close();
  await server.close();
}
