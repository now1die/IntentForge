import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { chromium } from "playwright";

const base=process.argv[2] ?? "http://127.0.0.1:4174";
const output=process.argv[3] ?? "../audit/phase15/performance/probes.json";
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
const client=await page.context().newCDPSession(page);
const report={environment:{chromium:browser.version(),viewport:"1440×900",motion:"reduce"},samples:{}};
const metrics=async()=>Object.fromEntries((await client.send("Performance.getMetrics")).metrics.map(row=>[row.name,row.value]));
const diff=(before,after)=>({taskMilliseconds:Math.round((after.TaskDuration-before.TaskDuration)*1000),
  heapBytes:after.JSHeapUsedSize,heapDeltaBytes:after.JSHeapUsedSize-before.JSHeapUsedSize});
async function measure(name, action) {
  const before=await metrics();
  const start=performance.now();
  await action();
  report.samples[name]={elapsedMilliseconds:Math.round(performance.now()-start),...diff(before,await metrics())};
}
const nav=(name)=>page.getByRole("navigation",{name:"Primary navigation"}).getByRole("link",{name,exact:true});
const button=(name)=>page.getByRole("button",{name,exact:true});
async function profileDashboard() {
  report.environment.viewport="1440×900 and 390×900";
  const colorScheme=process.argv.includes("--dark") ? "dark" : "light";
  report.environment.colorScheme=colorScheme;
  await page.emulateMedia({colorScheme});
  await page.goto(base+"/research");
  await button("Benchmarks").click();
  const dataset=page.getByRole("combobox",{name:"Benchmark dataset"});
  const profile=page.getByRole("combobox",{name:"Benchmark profile"});
  const metric=page.getByRole("combobox",{name:"Chart metric"});
  const family=page.getByRole("combobox",{name:"Defect family"});
  const chart=page.getByRole("img",{name:"Behavioral benchmark chart"});
  await dataset.selectOption("contractualDevelopment");
  await profile.selectOption("contractual-v3");
  await page.getByLabel("Chart grouping").selectOption("family");
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:900});
    for (let i=0;i<5;i++) await measure(`authored-family-${width}-${i+1}`,async()=>{
      await profile.selectOption("v3-tree");
      await metric.selectOption("precisionRecall");
      await family.selectOption({index:1});
      await chart.getByText("Top-ranked precision",{exact:true}).waitFor();
      await profile.selectOption("contractual-v3");
      await family.selectOption("");
      await metric.selectOption("agreement");
      await page.getByRole("table",{name:"Defect family metrics"}).getByText("Exact reference match",{exact:true}).waitFor();
    });
    const file=process.env.INTENTFORGE_DASHBOARD_PDF;
    if (file) {
      await page.emulateMedia({media:"print"});
      const paper=await page.locator(".research-center").evaluate(node=>getComputedStyle(node).backgroundColor);
      assert.equal(paper,"rgb(255, 255, 255)","Printed research panel must use a light paper surface");
      const pdf=`${file}-${width}.pdf`;
      await page.pdf({path:pdf,format:"A4",printBackground:true});
      const frozenUrl=new URL("../../benchmarks/reports/phase15-contractual-development-v3.json",import.meta.url);
      const frozen=JSON.parse(await readFile(frozenUrl,"utf8"));
      const expected=new Map();
      for (const row of frozen.rows.filter(row=>row.mode==="examples")) {
        const counts=expected.get(row.family) ?? {total:0,recall:0,exact:0};
        if (!row.original_matches) {
          const score=row.profiles["contractual-v3"];
          counts.total++;
          counts.recall+=Number(score.pool_recall);
          counts.exact+=Number(score.pool_exact);
        }
        expected.set(row.family,counts);
      }
      const text=execFileSync("pdftotext",["-layout",pdf,"-"],{encoding:"utf8"});
      const pages=text.split("\f").filter(sheet=>sheet.trim());
      assert(text.includes("phase15-contractual-development-v3.json"),"Printable report provenance missing");
      const lines=new Set(text.split(/\r?\n/).map(line=>line.trim().replace(/\s+/g," ")));
      for (const [family,{total,recall,exact}] of expected) {
        const values=total ? `${recall}/${total} ${exact}/${total}` : "Unavailable Unavailable";
        assert(lines.has(`${family} ${values}`),`Missing PDF family row: ${family} ${values}`);
      }
      (report.print ??= {})[width]={populatedPages:pages.length,verifiedFamilyRows:expected.size};
      await page.emulateMedia({media:"screen"});
    }
  }
}
async function profileWorkspaces() {
  await measure("cold-home",async()=>{
    await page.goto(base);
    await page.locator("canvas[data-frame]").waitFor();
  });
  await measure("reduced-motion-home-idle",()=>page.waitForTimeout(1500));
  await measure("monaco-ready",async()=>{
    await nav("Compiler").click();
    await page.locator(".source-editor .view-lines").waitFor();
  });
  await measure("repeat-navigation",async()=>{
    for(const [name,selector] of [["Research Lab",".research-controls"],["Learn",".lesson-cards"],["Compiler",".source-editor .view-lines"]]) {
      await nav(name).click();await page.locator(selector).waitFor();
    }
  });
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  const statements=Array.from({length:50},()=> "n += 1;").join("\n");
  await editor.focus();await page.keyboard.press("Control+A");
  await page.keyboard.insertText(`int f(int n){\n${statements}\nreturn n;\n}`);
  await nav("Research Lab").click();
  await measure("50-statement-graph",async()=>{
    await button("Run Research Analysis").click();
    await page.locator('[data-cfg] [data-block], svg[aria-label="Control-flow graph"] [data-block]').last().waitFor();
  });
  if (await page.getByRole("searchbox",{name:"Find node"}).count()) {
    await measure("graph-filter-and-find",async()=>{
      await page.getByRole("searchbox",{name:"Find node"}).fill("statement");await button("Next match").click();
    });
    await button("Benchmarks").click();
    const dataset=page.getByRole("combobox",{name:"Benchmark dataset"});
    await dataset.waitFor();
    await measure("chart-filter-and-cohort",async()=>{
      await dataset.selectOption("diagnostic");
      await page.getByRole("combobox",{name:"Defect family"}).selectOption("recursive-argument-order");
      await page.getByRole("combobox",{name:"Chart metric"}).selectOption("exact");
    });
    const sustained = process.argv.includes("--sustained-research");
    if (sustained || process.argv.includes("--research-follow-through")) {
      const idleSeconds = sustained ? 120 : 30;
      const target=page.getByRole("combobox",{name:"Benchmark profile"});
      const failures=page.getByRole("combobox",{name:"Inspect failed case"});
      const findings=page.getByRole("region",{name:"Benchmark case source"});
      for (const width of [1440,390]) {
        await page.setViewportSize({width,height:900});
        for (let repetition=1;repetition<=5;repetition++) {
          await dataset.selectOption("extension");
          await measure(`benchmark-drilldown-${width}-${repetition}`,async()=>{
            await dataset.selectOption("primeCache");
            await target.selectOption("semantic-v2");
            await failures.selectOption("semantic-v2/sympy-prime-cache/documented-defects");
            await findings.waitFor();
          });
        }
        await measure(`benchmark-idle-${idleSeconds}s-${width}`,()=>page.waitForTimeout(idleSeconds * 1000));
      }
      await page.setViewportSize({width:1440,height:900});
    }
    await button("Settings").click();
    await measure("ten-theme-switches",async()=>{
      const settings=page.getByRole("combobox",{name:"Appearance"});
      for(let index=0;index<10;index++) {
        const value=index%2?"light":"dark";
        await settings.selectOption(value);
        await page.waitForFunction(value=>document.documentElement.dataset.theme===value,value);
      }
    });
  }
}
async function profilePlayback() {
  let executions = 0;
  page.on("request", request => {
    if (request.method() === "POST" && request.url().endsWith("/v1/behavioral-verification")) executions++;
  });
  await page.goto(base+"/learn");
  await button("Try Example: An exclusive loop bound").click();
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  const pending = page.waitForResponse(response => response.request().method() === "POST"
    && response.url().endsWith("/v1/behavioral-verification"));
  await button("Analyze Intention").click();
  const recorded = await (await pending).json();
  assert.equal(recorded.availability.status, "available");
  await page.getByRole("link",{name:"Research Lab",exact:true}).click();

  const playback = page.getByRole("region",{name:"Execution trace playback"});
  const position = playback.getByLabel("Trace position");
  const maximum = Number(await position.getAttribute("max"));
  assert(maximum > 1, "A real recorded trace is required");
  const baseline = executions;
  assert(baseline > 0, "A private worker request is required");
  const started = performance.now();
  let rounds = 0;
  do {
    const sample = rounds + 1;
    await measure(`playback-scrub-${sample}`,async()=>{
      for (let step=0;step<16;step++) {
        await position.press(step%2 ? "End" : "Home");
        assert.equal(Number(await position.inputValue()), step%2 ? maximum : 0);
      }
      await position.press("Home");
      await playback.getByLabel("Speed").selectOption("0.25");
      await button("Play trace").click();
      await page.waitForFunction(() => document.querySelector('.execution-player input[type="range"]')?.value !== "0");
      await button("Pause trace").click();
    });
    await measure(`playback-theme-switch-${sample}`,async()=>{
      await button("Settings").click();
      const theme = sample%2 ? "dark" : "light";
      const paused = await position.inputValue();
      await page.getByRole("combobox",{name:"Appearance"}).selectOption(theme);
      await button("Close").click();
      await page.waitForFunction(value=>document.documentElement.dataset.theme===value, theme);
      assert.equal(await position.inputValue(), paused);
    });
    rounds++;
  } while (performance.now() - started < 60_000);
  assert.equal(executions, baseline, "Playback must reuse the recorded trace");
  report.playback = {rounds, keyboardScrubs:rounds*16, analyzedRequests:baseline, additionalRequests:executions-baseline,
    elapsedMilliseconds:Math.round(performance.now()-started)};
}
try {
  await client.send("Performance.enable");
  if (process.argv.includes("--dashboard-family")) await profileDashboard();
  else if (process.argv.includes("--sustained-playback")) await profilePlayback();
  else await profileWorkspaces();
  await mkdir(path.dirname(output),{recursive:true});
  await writeFile(output,JSON.stringify(report,null,2)+"\n");
} finally {await browser.close();}
