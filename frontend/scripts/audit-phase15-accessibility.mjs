import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright";
const [axe, baseline, candidate, reportFile, scope] = process.argv.slice(2);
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
    violations:findings.violations.map(row=>({id:row.id,impact:row.impact,targets:row.nodes.map(node=>node.target),
      details:row.nodes.map(node=>node.failureSummary)})),
    needsReview:findings.incomplete.map(row=>({id:row.id,count:row.nodes.length}))});
  console.log(build,state,root??"light",width,results.at(-1).violations.map(row=>[row.id,row.targets]));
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

async function auditNewResearchStates() {
  const base=candidate.replace(/\/$/,"");
  for(const theme of ["light","dark"]) {
    for(const width of [1440,768,390]) {
      const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce",colorScheme:theme});
      await context.addInitScript(value=>localStorage.setItem("intentforge.theme",value),theme);
      const page=await context.newPage();
      const button=name=>page.getByRole("button",{name,exact:true});
      await open(page,base,"/research");
      await button("Benchmarks").click();
      await page.getByLabel("Benchmark dataset").selectOption("primeCache");
      await page.getByLabel("Benchmark profile").selectOption("semantic-v2");
      await page.getByLabel("Inspect failed case").selectOption("semantic-v2/sympy-prime-cache/documented-defects");
      await report(page,"Phase 15","SymPy benchmark failure");
      await open(page,base,"/research");
      const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
      await editor.focus();
      await page.keyboard.press("Control+A");
      await page.keyboard.insertText("int inc(int n){return n+1;}\nint f(int n){return inc(\n  n\n);}");
      await button("Run Research Analysis").click();
      await button("Program Relationships").click();
      await page.getByLabel("Relationship function").selectOption("f");
      await page.getByText("Show call and argument graph",{exact:true}).click();
      const graph=page.getByRole("region",{name:"Call and argument graph",exact:true});
      await graph.getByRole("button",{name:"inc",exact:true}).click();
      await graph.getByRole("button",{name:"Collapse arguments",exact:true}).click();
      await graph.getByRole("button",{name:"inc · 1 hidden",exact:true}).waitFor();
      await report(page,"Phase 15","Collapsed call argument");
      await context.close();
    }
  }
  if (results.some(row=>row.width[1]>row.width[0] || row.violations.length)) process.exitCode=1;
}

async function auditScopedDataflow() {
  const base=candidate.replace(/\/$/,"");
  for (const theme of ["light","dark"]) {
    for (const width of [1440,768,390]) {
      const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce",colorScheme:theme});
      await context.addInitScript(value=>localStorage.setItem("intentforge.theme",value),theme);
      const page=await context.newPage();
      await open(page,base,"/research");
      const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
      await editor.focus();
      await page.keyboard.press("Control+A");
      await page.keyboard.insertText("int f(int n){\n int x=0;\n if(n>0){\n  int x=2;\n  n+=x;\n } else { x=3; }\n return x;\n}\nint g(int value){return f(value);}");
      await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
      await page.getByRole("button",{name:"Dataflow",exact:true}).click();
      await page.getByLabel("Dataflow function").selectOption("f");
      await page.getByText("Show dependency graph",{exact:true}).click();
      await page.getByLabel("Collapse dependency component").selectOption({index:1});
      await page.getByRole("checkbox",{name:"Return uses only"}).check();
      await page.getByRole("table",{name:"Reaching definitions"}).getByRole("rowheader",{name:"x",exact:true}).first().waitFor();
      await report(page,"Phase 15","Scoped dataflow and collapsed dependency component");
      await context.close();
    }
  }
  if (results.some(row=>row.width[1]>row.width[0] || row.violations.length)) process.exitCode=1;
}

async function auditIntentionEvidence() {
  const base=candidate.replace(/\/$/,"");
  for (const theme of ["light","dark"]) {
    for (const width of [1440,768,390]) {
      const context=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce",colorScheme:theme});
      await context.addInitScript(value=>localStorage.setItem("intentforge.theme",value),theme);
      const page=await context.newPage();
      await open(page,base,"/learn");
      await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
      await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
      await page.getByText("Intention evidence",{exact:true}).click();
      const graph=page.getByRole("group",{name:"Intention evidence graph"});
      await graph.getByRole("button",{name:/^Candidate ·/}).first().click();
      await page.getByRole("region",{name:"Selected intention evidence"}).getByText("Behavior remains unverified for this candidate.").waitFor();
      await report(page,"Phase 15","Intention evidence with an unverified candidate");
      await context.close();
    }
  }
  if (results.some(row=>row.width[1]>row.width[0] || row.violations.length)) process.exitCode=1;
}

try {
  if (scope==="--research-follow-through") await auditNewResearchStates();
  if (scope==="--scoped-dataflow") await auditScopedDataflow();
  if (scope==="--intention-evidence") await auditIntentionEvidence();
  const builds=scope ? [] :
    [["Optimus", baseline, ["light"]], ["Phase 15", candidate, ["light", "dark"]]];
  for (const [build, url, themes] of builds) {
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
