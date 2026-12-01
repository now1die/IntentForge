import { mkdir, writeFile } from "node:fs/promises";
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
try {
  await client.send("Performance.enable");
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
    if (process.argv.includes("--research-follow-through")) {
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
        await measure(`benchmark-idle-30s-${width}`,()=>page.waitForTimeout(30_000));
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
  await mkdir(path.dirname(output),{recursive:true});
  await writeFile(output,JSON.stringify(report,null,2)+"\n");
} finally {await browser.close();}
