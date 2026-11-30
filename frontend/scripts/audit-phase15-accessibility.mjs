import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright";
const [axe, baseline, candidate, reportFile] = process.argv.slice(2);
if (!axe || !baseline || !candidate || !reportFile) {
  throw new Error("Provide the local axe-core script, baseline preview URL, candidate preview URL and report path.");
}
const output = resolve(reportFile);
await mkdir(dirname(output), { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
const results = [];
const viewport = {width:1440,height:900};

async function report(page, build, state) {
  const root = await page.locator("html").getAttribute("data-theme");
  const width = await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  await page.addScriptTag({path:axe});
  const findings = await page.evaluate(async()=>await window.axe.run({
    runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]},
  }));
  results.push({build,state,theme:root??"light",width,passed:findings.passes.length,
    violations:findings.violations.map(row=>({id:row.id,impact:row.impact,targets:row.nodes.map(node=>node.target)})),
    needsReview:findings.incomplete.map(row=>({id:row.id,count:row.nodes.length}))});
  console.log(build,state,root??"light",width,results.at(-1).violations.map(row=>[row.id,row.targets.length]));
  await writeFile(output, JSON.stringify(results,null,2)+"\n");
}

async function open(page, base, route) {
  await page.goto(base+route);
  await page.locator(".product h1").first().waitFor();
  if (route==="/compiler"||route==="/intention"||route==="/research") await page.locator(".source-editor .view-lines").waitFor();
  if (route==="/") await page.locator("canvas[data-frame]").waitFor();
  if (route==="/learn") await page.locator(".lesson-cards").waitFor();
  await page.evaluate(()=>document.fonts.ready);
}

try {
  for (const [build, url, themes] of [["Optimus", baseline, ["light"]], ["Phase 15", candidate, ["light", "dark"]]]) {
    const base = url.replace(/\/$/, "");
    for (const theme of themes) {
      const context=await browser.newContext({viewport,reducedMotion:"reduce",colorScheme:theme});
      await context.addInitScript(theme=>localStorage.setItem("intentforge.theme",theme),theme);
      const page=await context.newPage();
      const button=name=>page.getByRole("button",{name,exact:true});
      for(const route of ["/","/compiler","/intention","/research","/learn"]) {
        await open(page,base,route);
        await report(page,build,route);
      }
      if (build==="Phase 15") {
        await page.getByText("Interactive exercises",{exact:true}).click();
        await report(page,build,"interactive exercises");
        await open(page,base,"/research");
        await button("Run Research Analysis").click();
        await page.getByRole("group",{name:"Control-flow graph",exact:true}).waitFor();
        await report(page,build,"control-flow graph");
        await button("AST").click();
        await page.getByText("Show syntax hierarchy",{exact:true}).click();
        await page.getByRole("img",{name:"Syntax hierarchy minimap",exact:true}).waitFor();
        await report(page,build,"bounded syntax hierarchy");
        await button("Benchmarks").click();
        await page.getByRole("heading",{name:"Benchmark explorer",exact:true}).waitFor();
        await report(page,build,"benchmark dashboard");
        await page.setViewportSize({width:390,height:844});
        await open(page,base,"/intention");
        await report(page,build,"mobile intention");
      }
      await context.close();
    }
  }
} finally { await browser.close(); }
