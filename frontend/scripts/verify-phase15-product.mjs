import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";

const [mode, base, output] = process.argv.slice(2);
assert(["visual", "background", "sustained"].includes(mode) && base && output,
  "Use visual, background or sustained with a local built preview URL and output directory.");
await mkdir(output, { recursive: true });
const headedEndpoint = process.env.INTENTFORGE_HEADED_CDP;
assert(mode !== "background" || headedEndpoint, "Start a dedicated headed Chromium with remote debugging.");
const browser = mode === "background"
  ? await chromium.connectOverCDP(headedEndpoint, { noDefaults: true })
  : await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
const report = {
  revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  chromium: browser.version(),
  mode,
};
const viewport = { width: 1440, height: 900 };
const editorName = "Mini-C source editor";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const nav = (page, name) => page.getByRole("navigation", { name: "Primary navigation" })
  .getByRole("link", { name, exact: true });

async function source(page, code) {
  await page.getByRole("textbox", { name: editorName, exact: true }).focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(code);
  await page.keyboard.press("Control+Home");
  await expect(page.locator(".source-editor .view-lines")).toContainText(code.split("\n")[0]);
}

async function keyboardAction(control) {
  await control.focus();
  await expect(control).toBeFocused();
  await expect.poll(() => control.evaluate(node => node.matches(":focus-visible"))).toBe(true);
  await control.press("Enter");
}

async function visual() {
  report.samples = [];
  async function inspect(page, name, region, theme, size, capture) {
    await expect(region).toBeVisible();
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    const widths = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
    assert(widths[1] <= widths[0], `${theme} ${size.width} ${name} overflows: ${widths}`);
    const sample = { name, theme, viewport: size, widths };
    if (capture) {
      const axe = process.env.INTENTFORGE_AXE_SCRIPT;
      if (axe) {
        await page.addScriptTag({ path: axe });
        sample.violations = await page.evaluate(async () => {
          const results = await window.axe.run({
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
          });
          return results.violations.map(row => ({ id: row.id, targets: row.nodes.map(node => node.target) }));
        });
      }
      await region.screenshot({ path: join(output, `${name}-${theme}.jpg`), type: "jpeg", quality: 73 });
    }
    report.samples.push(sample);
  }
  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
    const state = page.getByRole("region", { name: "Logical array scan regions" });
    const returns = page.getByRole("region", { name: "Successful integer return bounds" });
    await page.addInitScript(value => { localStorage.setItem("intentforge.theme", value); }, theme);
    await page.goto(base + "/research");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await source(page, "int f(int n){\nint a[8];int b[4];\nif(n<0||n>8)return 0;\nfor(int i=0;i<n;i++){a[i]=i;b[i]=i;}return 1;}\n"
      + "int top(int x){return clamp(x);}\nint clamp(int x){if(x<-2)return -2;if(x>5)return 5;return x;}");
    await keyboardAction(button(page, "Run Research Analysis"));
    for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 800], [768, 1024], [390, 844]]) {
      const size = { width, height };
      await page.setViewportSize(size);
      await keyboardAction(button(page, "Program State"));
      await page.getByLabel("State function").selectOption("f");
      await expect(state).toContainText("Source guards prove the capacity bound.");
      await inspect(page, "logical-array-regions", state, theme, size, width === 768);
      await keyboardAction(state.getByRole("button", { name: "Guard on line 3" }));
      await expect(page.getByRole("textbox", { name: editorName, exact: true })).toBeFocused();
      await keyboardAction(button(page, "Program Relationships"));
      await page.getByLabel("Relationship function").selectOption("top");
      await expect(returns).toContainText("Every successful return is within [-2, 5].");
      await inspect(page, "return-bounds", returns, theme, size, width === 390);
      await keyboardAction(returns.getByRole("button", { name: "Return on line 5" }));
      await expect(page.getByRole("textbox", { name: editorName, exact: true })).toBeFocused();
      if (width === 1920) {
        const splitter = page.getByRole("separator", { name: "Resize research evidence panel" });
        const initial = Number(await splitter.getAttribute("aria-valuenow"));
        await splitter.focus();
        await expect(splitter).toBeFocused();
        await splitter.press("ArrowLeft");
        await expect(splitter).toHaveAttribute("aria-valuenow", String(initial + 2));
        await splitter.press("ArrowRight");
        await expect(splitter).toHaveAttribute("aria-valuenow", String(initial));
      }
      if (width === 1280 || width === 390) {
        await keyboardAction(button(page, "Ablation Studies"));
        const table = page.getByRole("table").filter({ has: page.getByRole("columnheader", { name: "Component" }) });
        await expect(table.getByRole("rowheader", { name: "Combined" })).toBeVisible();
        await inspect(page, "ablation-studies", table, theme, size, width === 1280);
      }
      if (width === 390) {
        await keyboardAction(button(page, "Control-flow graph"));
        await page.getByLabel("Graph function").selectOption("f");
        const trigger = button(page, "Focus control-flow graph");
        await keyboardAction(trigger);
        const exit = button(page, "Exit focus mode");
        await expect(exit).toBeFocused();
        const dialog = page.getByRole("dialog").filter({ has: exit });
        await expect(dialog.getByRole("img", { name: "Graph minimap" })).toBeVisible();
        await inspect(page, "graph-focus", dialog, theme, size, theme === "dark");
        await exit.press("Escape");
        await expect(trigger).toBeFocused();
      }
    }
    await page.close();
  }
  const failures = report.samples.filter(sample => sample.violations?.length);
  assert.deepEqual(failures, [], "Populated visualization axe findings");
}

async function background() {
  const [context] = browser.contexts();
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto(base + "/learn");
  await button(page, "Try Example: An exclusive loop bound").click();
  await page.getByText("Advanced Settings", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Record runtime trace when available" }).check();
  const reply = page.waitForResponse(response => response.request().method() === "POST"
    && response.url().endsWith("/v1/behavioral-verification"));
  await button(page, "Analyze Intention").click();
  const payload = await (await reply).json();
  assert.equal(payload.availability.boundary, "isolated-local-v1");
  assert.equal(payload.availability.status, "available");
  await nav(page, "Research Lab").click();
  const panel = page.getByRole("region", { name: "Execution trace playback" });
  const slider = panel.getByLabel("Trace position");
  await slider.press("Home");
  await panel.getByLabel("Speed").selectOption("0.25");
  const cdp = await context.newCDPSession(page);
  const opened = context.waitForEvent("page");
  const root = await browser.newBrowserCDPSession();
  await root.send("Target.createTarget", {
    url: "about:blank", newWindow: false, background: true,
  });
  const other = await opened;
  await other.goto(base + "/learn");
  const otherCdp = await context.newCDPSession(other);
  assert.equal((await cdp.send("Browser.getWindowForTarget")).windowId,
    (await otherCdp.send("Browser.getWindowForTarget")).windowId);
  await page.bringToFront();
  await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("visible");
  const recording = process.env.INTENTFORGE_RECORD_READY;
  if (recording) {
    await writeFile(recording, "");
    await new Promise(resolve => setTimeout(resolve, 700));
  }
  await button(panel, "Play trace").click();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(0);
  await other.bringToFront();
  await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("hidden");
  await expect(button(panel, "Play trace")).toBeEnabled();
  const paused = await slider.inputValue();
  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal(await slider.inputValue(), paused);
  await page.bringToFront();
  await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("visible");
  await expect(slider).toHaveValue(paused);
  await expect(button(panel, "Play trace")).toBeEnabled();
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue(String(Number(paused) + 1));
  report.playback = { paused: Number(paused), observedAfterReturn: Number(paused),
    keyboardScrubbedTo: Number(paused) + 1, hiddenMilliseconds: 1100, worker: payload.availability.boundary };
  report.visibility = "Browser-reported document visibility after activating another tab in headed Chromium";
  const graph = page.getByRole("group", { name: "Control-flow graph", exact: true });
  const transform = graph.locator("[data-graph-transform]");
  await button(page, "Zoom in").click();
  report.graph = await button(page, "Fit graph").evaluate(element => {
    const group = document.querySelector("[data-graph-transform]");
    window.fitVisibility = new Promise(resolve => {
      document.addEventListener("visibilitychange", () => {
        resolve({ hidden: document.hidden, animations: group.getAnimations().length });
      }, { once: true });
    });
    element.click();
    return { started: group.getAnimations().some(animation => animation.playState === "running") };
  });
  assert(report.graph.started);
  await other.bringToFront();
  report.graph.onVisibilityChange = await page.evaluate(() => Promise.race([window.fitVisibility,
    new Promise((_, reject) => setTimeout(() => reject(new Error("No actual tab visibility event")), 3000)),
  ]));
  assert.deepEqual(report.graph.onVisibilityChange, { hidden: true, animations: 0 });
  await page.bringToFront();
  await expect.poll(() => page.evaluate(() => document.visibilityState)).toBe("visible");
  assert.equal(await transform.evaluate(node => node.getAnimations().length), 0);
  if (recording) await new Promise(resolve => setTimeout(resolve, 900));
  await other.close();
}

async function sustained() {
  const page = await browser.newPage({ viewport, reducedMotion: "no-preference" });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const timing = () => cdp.send("Performance.getMetrics").then(reply =>
    Object.fromEntries(reply.metrics.map(({ name, value }) => [name, value])));
  const chart = page.getByRole("img", { name: "Behavioral benchmark chart" });
  const metric = page.getByLabel("Chart metric", { exact: true });
  const graph = page.getByRole("group", { name: "Control-flow graph", exact: true });
  const program = "int f(int n){\n" + "n += 1;\n".repeat(50) + "return n;\n}";
  await page.goto(base + "/research");
  await source(page, program);
  await button(page, "Run Research Analysis").click();
  await expect.poll(() => graph.locator("[data-block]").count()).toBeGreaterThan(45);
  const samples = [];
  const start = performance.now();
  const before = await timing();
  while (performance.now() - start < 60_000) {
    const round = performance.now();
    await nav(page, "Compiler").click();
    const editor = page.getByRole("textbox", { name: editorName, exact: true });
    await editor.press("Control+End");
    const typing = performance.now();
    await page.keyboard.type("x");
    await expect(page.locator(".source-editor .view-lines")).toContainText("}x");
    const typingMs = performance.now() - typing;
    await page.keyboard.press("Control+Z");
    await expect(page.locator(".source-editor .view-lines")).not.toContainText("}x");
    await nav(page, "Research Lab").click();
    await button(page, "Control-flow graph").click();
    await button(page, "Run Research Analysis").click();
    await expect.poll(() => graph.locator("[data-block]").count()).toBeGreaterThan(45);
    const graphStart = performance.now();
    await page.getByRole("searchbox", { name: "Find node" }).fill("statement");
    await button(page, "Next match").click();
    const graphMs = performance.now() - graphStart;
    await button(page, "Benchmarks").click();
    await page.getByRole("combobox", { name: "Benchmark dataset", exact: true }).selectOption("tickDifference");
    await metric.selectOption("alerts");
    await expect(chart).toContainText("0/1");
    const chartStart = performance.now();
    await metric.selectOption("abstention");
    await expect(chart).toContainText("2/2");
    await metric.selectOption("alerts");
    await expect(chart).toContainText("0/1");
    const chartMs = performance.now() - chartStart;
    const theme = samples.length % 2 ? "light" : "dark";
    await button(page, "Settings").click();
    await page.getByLabel("Appearance", { exact: true }).selectOption(theme);
    await button(page, "Close").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await nav(page, "Compiler").click();
    await expect(editor).toBeAttached();
    await nav(page, "Research Lab").click();
    await button(page, "Run Research Analysis").waitFor();
    const sample = await timing();
    samples.push({ typingMs, graphMs, chartMs, roundMs: performance.now() - round,
      heapBytes: sample.JSHeapUsedSize, taskMs: (sample.TaskDuration - before.TaskDuration) * 1000 });
  }
  Object.assign(report, { viewport, elapsedMs: performance.now() - start, motion: "no-preference",
    initialHeapBytes: before.JSHeapUsedSize, samples });
}

try {
  await { visual, background, sustained }[mode]();
} finally {
  await browser.close();
  await writeFile(join(output, `${mode}.json`), JSON.stringify(report, null, 2) + "\n");
}
