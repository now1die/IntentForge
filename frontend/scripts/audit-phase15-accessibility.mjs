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

async function auditClassicThemes() {
  const base=candidate.replace(/\/$/,"");
  for (const theme of ["light","dark"]) {
    const context=await browser.newContext({viewport,reducedMotion:"reduce",colorScheme:theme});
    const page=await context.newPage();
    await page.goto(base+"/classic");
    await page.locator(".source-editor .view-lines").waitFor();
    await page.getByLabel("Appearance").selectOption(theme);
    await page.getByRole("button",{name:"Analyze",exact:true}).click();
    await page.getByRole("tab",{name:"Tokens",exact:true}).click();
    await page.getByRole("table",{name:"Compiler token stream"}).waitFor();
    await report(page,"Phase 15","Classic compiler and populated tokens");
    await context.close();
  }
  if (results.some(row=>row.width[1]>row.width[0] || row.violations.length)) process.exitCode=1;
}

async function auditThemeOverlays() {
  const base=candidate.replace(/\/$/,"");
  for (const theme of ["light","dark"]) {
    const context=await browser.newContext({viewport,reducedMotion:"reduce",colorScheme:theme});
    const page=await context.newPage();
    const button=name=>page.getByRole("button",{name,exact:true});
    await open(page,base,"/compiler");
    await button("Open command palette").click();
    await page.getByRole("combobox",{name:"Find a command"}).fill("editor");
    await report(page,"Phase 15","Populated command palette");
    await page.keyboard.press("Escape");
    await button("Focus source editor").click();
    await page.getByRole("dialog",{name:"Source editor"}).waitFor();
    await report(page,"Phase 15","Editor focus dialog");
    await button("Exit focus mode").click();
    await button("Copy source code").click();
    await page.locator(".copy-feedback").waitFor();
    await report(page,"Phase 15","Clipboard feedback");
    await page.route("**/api/health",route=>route.abort());
    await open(page,base,"/compiler");
    await page.getByText("The backend is offline.",{exact:false}).waitFor();
    await report(page,"Phase 15","Compiler offline");
    await page.unroute("**/api/health");
    await open(page,base,"/learn");
    await page.getByText("Interactive exercises",{exact:true}).click();
    const library=page.getByRole("region",{name:"Interactive exercise library"});
    await library.getByRole("button",{name:"Explore a syntax tree",exact:true}).click();
    await library.getByRole("button",{name:"Reveal hint",exact:true}).click();
    await library.getByRole("radio",{name:"VariableDeclaration",exact:true}).check();
    await library.getByRole("button",{name:"Check exercise",exact:true}).click();
    await library.getByRole("status",{name:"Exercise feedback"}).getByText("Try again",{exact:true}).waitFor();
    await report(page,"Phase 15","Learning hint and retry");
    await context.close();
  }
  if (results.some(row=>row.width[1]>row.width[0] || row.violations.length)) process.exitCode=1;
}

async function auditRecordedViews() {
  const base=candidate.replace(/\/$/,"");
  for (const theme of ["light","dark"]) {
    const context=await browser.newContext({viewport,reducedMotion:"reduce",colorScheme:theme});
    const page=await context.newPage();
    const button=name=>page.getByRole("button",{name,exact:true});
    const nav=page.getByRole("navigation",{name:"Primary navigation"});
    await open(page,base,"/learn");
    await button("Try Example: An exclusive loop bound").click();
    await page.getByText("Advanced Settings",{exact:true}).click();
    await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
    const requested=page.waitForResponse(response=>response.request().method()==="POST" &&
      new URL(response.url()).pathname.endsWith("/v1/behavioral-verification"));
    await button("Analyze Intention").click();
    const recorded=await (await requested).json();
    const events=recorded.original?.execution?.playback?.events;
    const write=events?.filter(event=>event.vector===0).findIndex(event=>
      event.changes.some(change=>change.operation==="write" && change.name==="a"));
    if (write==null || write<0) throw new Error("The private worker did not record an array write");
    await nav.getByRole("link",{name:"Research Lab",exact:true}).click();
    const trace=page.getByRole("region",{name:"Execution trace playback"});
    await trace.getByLabel("Trace position").fill(String(write));
    await trace.locator("details summary").filter({hasText:/a · int\[\]/}).click();
    await trace.locator(".execution-cells li[data-changed]").first().waitFor();
    await report(page,"Phase 15","Recorded array and variable state");
    await trace.getByRole("button",{name:"Jump to recorded fault"}).click();
    await trace.locator(".trace-runtime-issue[data-trace-current]").waitFor();
    await report(page,"Phase 15","Recorded runtime fault");
    await nav.getByRole("link",{name:"Intention",exact:true}).click();
    await page.getByText(/Repair history \d+ events/).click();
    const history=page.getByRole("region",{name:"Repair timeline"});
    await history.getByRole("button",{name:/Behavioral verification/}).last().click();
    await history.getByText("Recorded worker results",{exact:true}).click();
    await report(page,"Phase 15","Repair history with private observations");
    await context.close();
  }
  if (results.some(row=>row.width[1]>row.width[0] || row.violations.length)) process.exitCode=1;
}

async function auditThemeSemantics(privateWorker) {
  const base=candidate.replace(/\/$/,"");
  for (const theme of ["light","dark"]) {
    const context=await browser.newContext({viewport,reducedMotion:"reduce",colorScheme:theme});
    const page=await context.newPage();
    const button=name=>page.getByRole("button",{name,exact:true});
    async function source(value) {
      await page.getByRole("textbox",{name:"Mini-C source editor",exact:true}).focus();
      await page.keyboard.press("Control+A");
      await page.keyboard.insertText(value);
    }
    async function contrast(label,selector,fg,bg,minimum) {
      const ratio=await page.locator(selector).first().evaluate((node,[fg,bg])=>{
        function luminance(value) {
          const channels=value.match(/[\d.]+/g)?.map(Number) ?? [];
          if (channels.length!==3) throw new Error("Expected an opaque computed color: "+value);
          return channels.reduce((sum,value,index)=>{
            const s=value/255;
            return sum+[.2126,.7152,.0722][index]*(s<=.04045 ? s/12.92 : ((s+.055)/1.055)**2.4);
          },0);
        }
        function background(element) {
          const value=getComputedStyle(element).backgroundColor;
          return value==="rgba(0, 0, 0, 0)" ? background(element.parentElement) : value;
        }
        const styles=getComputedStyle(node);
        const a=luminance(styles.getPropertyValue(fg)), b=luminance(bg ? styles.getPropertyValue(bg) : background(node));
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      },[fg,bg]);
      const row=results.at(-1);
      (row.contrast ??= []).push({label,ratio:Number(ratio.toFixed(2)),minimum,passed:ratio>=minimum});
      console.log(theme,label,ratio.toFixed(2),minimum);
      await writeFile(output,JSON.stringify(results,null,2)+"\n");
    }
    await open(page,base,"/compiler");
    await source("int f(){return 4@;}");
    await button("Analyze Code").click();
    await page.locator('.diagnostic-row').first().getByText(/lexical · error/).waitFor();
    await report(page,"Phase 15","Compiler diagnostics");
    await contrast("Diagnostic text",".diagnostic-row strong","color",null,4.5);
    await source("int f(){return 4;}");
    await button("Analyze Code").click();
    await button("Inspect tokens").click();
    await page.locator(".token-location").first().click();
    await page.locator("[data-token-selected]").waitFor();
    await report(page,"Phase 15","Selected token");
    await contrast("Selected token type","[data-token-selected] > .accent","color",null,4.5);

    await open(page,base,"/research");
    await source("int f(int n){int x=0;for(int i=0;i<n;i++){if(i==2)continue;x+=i;}return x;}");
    await button("Run Research Analysis").click();
    await page.locator('[data-kind="loop_latch"] rect').first().waitFor();
    await report(page,"Phase 15","Control flow with loop and condition");
    await contrast("Condition outline",'[data-kind="branch"] polygon',"stroke","fill",3);
    await contrast("Loop update outline",'[data-kind="loop_latch"] rect',"stroke","fill",3);
    await contrast("Selected block outline",'[data-block][data-selected="true"] rect',"stroke","fill",3);

    await open(page,base,"/learn");
    await button("Try Example: Addition or subtraction?").click();
    await button("Analyze Intention").click();
    await page.getByRole("heading",{name:"Suggested Fixes",exact:true}).waitFor();
    if (privateWorker) {
      await page.getByText("Verified on supplied tests",{exact:true}).waitFor();
      await page.getByText("Intention evidence",{exact:true}).click();
      await page.getByRole("button",{name:/^Failed check · MISMATCHES SUPPLIED TESTS/}).waitFor();
      await page.getByRole("button",{name:/^Passed check · MATCHES SUPPLIED TESTS/}).waitFor();
      await report(page,"Phase 15","Private match and mismatch");
      await contrast("Verified badge",".intent-result .p14-badge.success","color",null,4.5);
      await contrast("Mismatch outline",'.evidence-graph [data-tone="failure"] rect',"stroke","fill",3);
    }
    await button("Review Repair").click();
    const dialog=page.getByRole("dialog",{name:"Review source change"});
    await dialog.waitFor();
    await report(page,"Phase 15",privateWorker ? "Private repair dialog" : "Analysis-only repair dialog");
    if (!privateWorker) await contrast("Unverified badge",".intent-result .p14-badge.unverified","color",null,4.5);
    await contrast("Removed diff text",'.repair-dialog [data-sign="−"]',"color",null,4.5);
    await contrast("Added diff text",'.repair-dialog [data-sign="+"]',"color",null,4.5);
    await context.close();
  }
  if (results.some(row=>row.width[1]>row.width[0] || row.violations.length || row.contrast?.some(check=>!check.passed))) process.exitCode=1;
}

try {
  if (scope==="--research-follow-through") await auditNewResearchStates();
  if (scope==="--scoped-dataflow") await auditScopedDataflow();
  if (scope==="--intention-evidence") await auditIntentionEvidence();
  if (scope==="--theme-overlays") await auditThemeOverlays();
  if (scope==="--recorded-views") await auditRecordedViews();
  if (scope==="--classic-theme") await auditClassicThemes();
  if (scope==="--theme-semantics" || scope==="--theme-semantics-private")
    await auditThemeSemantics(scope==="--theme-semantics-private");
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
