import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const root = path.resolve(process.argv[3] ?? "../audit/phase15");
const mode = process.argv[4] ?? "--screenshots";
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const outlets=[["/","home"],["/compiler","compiler"],["/intention","intention"],["/research","research"],["/learn","learn"]];
const verification=[];
const evidence=await browser.newContext({viewport:{width:1440,height:900}, acceptDownloads:true});
const page=await evidence.newPage();
const button=(label)=>page.getByRole("button",{name:label,exact:true});
const combo=(label)=>page.getByRole("combobox",{name:label,exact:true});
const heading=(label)=>page.getByRole("heading",{name:label,exact:true});
const nav=(label)=>page.getByRole("navigation",{name:"Primary navigation"}).getByRole("link",{name:label,exact:true});
const wait=(ms=280)=>page.waitForTimeout(ms);
async function open(route) {
  await page.goto(base+route);
  await page.locator("h1").first().waitFor();
}
async function capture(name,fullPage=false) {
  const filename=path.join(root,"screenshots",name+".jpg");
  await mkdir(path.dirname(filename),{recursive:true});
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:filename,type:"jpeg",quality:78,fullPage});
}
async function changeSource(source) {
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true}).first();
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(source);
}
async function addition({trace=false}={}) {
  await open("/learn");
  await button("Try Example: Addition or subtraction?").click();
  if (trace) {
    await page.getByText("Advanced Settings",{exact:true}).click();
    await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  }
  await button("Analyze Intention").click();
  await heading("Suggested Fixes").waitFor();
}
async function lessonRun(name) {
  await open("/learn");
  await button("Try Example: "+name).click();
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  const response=page.waitForResponse(item=>item.request().method()==="POST" &&
    new URL(item.url()).pathname.endsWith("/v1/behavioral-verification"),{timeout:18_000});
  await button("Analyze Intention").click();
  const payload=await (await response).json();
  if (!payload.original?.execution?.playback) {
    throw new Error(`Original worker trace unavailable (${payload.availability?.status ?? "missing availability"}, ${payload.original?.status ?? "missing original"})`);
  }
  await nav("Research Lab").click();
  const region=page.getByRole("region",{name:"Execution trace playback"});
  await region.waitFor();
  return {region,execution:payload.original.execution};
}
async function seek(region,execution,predicate) {
  const index=execution.playback.events.filter(row=>row.vector===0).findIndex(predicate);
  if(index<0) throw new Error("The required observation did not occur within recording limits");
  const position=region.locator('input[type="range"]');
  await position.focus();
  await position.press("Home");
  for(let count=0;count<index;count++) await position.press("ArrowRight");
  await wait(220);
}
async function research() {
  await open("/research");
  await changeSource("int total(int n) {\n  int sum=0;\n  for(int i=0;i<n;i++){if(i==2)continue;sum+=i;}\n  return sum;\n}");
  await button("Run Research Analysis").click();
  await page.getByRole("group",{name:"Control-flow graph",exact:true}).waitFor();
}
async function record(name, run) {
  const filter=process.env.INTENTFORGE_CAPTURE_FILTER;
  if (filter && !name.startsWith(filter)) return;
  const client=await evidence.newCDPSession(page);
  const temp=await mkdtemp(path.join(tmpdir(),"intentforge-frames-"));
  const output=path.join(root,"animations");
  const frames=[], writes=[];
  await mkdir(output,{recursive:true});
  client.on("Page.screencastFrame",frame=>{
    const now=frame.metadata.timestamp ?? Date.now()/1000;
    void client.send("Page.screencastFrameAck",{sessionId:frame.sessionId}).catch(()=>{});
    if (frames.length>=170 || frames.length && now-frames.at(-1).time<.055) return;
    const file=path.join(temp,frames.length+".jpg");
    frames.push({time:now,file});
    writes.push(writeFile(file,frame.data,"base64"));
  });
  try {
    await client.send("Page.startScreencast",{format:"jpeg",quality:44,maxWidth:950,maxHeight:640,everyNthFrame:2});
    await run();
    await wait(450);
    await client.send("Page.stopScreencast");
    await Promise.all(writes);
    if (frames.length<5) throw new Error("Insufficient captured frames");
    const list=path.join(temp,"frames.txt");
    await writeFile(list,frames.map((frame,index)=>{
      const duration=Math.max(.05,Math.min(.65,(frames[index+1]?.time ?? frame.time+.16)-frame.time));
      return `file '${frame.file}'\nduration ${duration.toFixed(3)}`;
    }).join("\n")+"\n");
    const encode=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","concat","-safe","0","-i",list,
      "-vf","fps=18,scale=trunc(iw/2)*2:trunc(ih/2)*2","-c:v","libx264","-threads","1","-pix_fmt","yuv420p",
      "-crf","29","-movflags","+faststart",path.join(output,name+".mp4")],{encoding:"utf8"});
    if (encode.status!==0) throw new Error(encode.stderr||encode.error?.message);
    verification.push({name,frames:frames.length,status:"captured"});
  } catch(error) {
    verification.push({name,frames:frames.length,status:"failed",detail:String(error).split("\n")[0]});
    console.error(name,error);
  } finally {
    await client.detach();
    await rm(temp,{recursive:true,force:true});
  }
}

try {
  if (mode==="--screenshots") {
    for (const theme of ["light","dark"]) {
      await page.goto(base);
      await page.evaluate(value=>localStorage.setItem("intentforge.theme",value),theme);
      for (const [width,height] of [[1440,900],[768,1024],[390,844]]) {
        await page.setViewportSize({width,height});
        for (const [route,name] of outlets) {
          await open(route);
          if (route==="/") await page.locator("canvas[data-frame]").waitFor();
          if (route==="/compiler") await page.locator(".source-editor .view-lines").waitFor();
          await wait(330);
          await capture(`${theme}/${width}/${name}`);
          const observation=await page.evaluate(()=>({width:innerWidth,contentWidth:document.documentElement.scrollWidth,theme:document.documentElement.dataset.theme}));
          verification.push({name:route,...observation});
        }
      }
    }
  } else if (mode==="--inline-preview") {
    await addition();
    await page.getByText("Editor tools",{exact:true}).click();
    await button("Inline repair preview").click();
    await page.locator(".inline-repair-addition").waitFor();
    await page.getByRole("region",{name:"Inline repair evidence"}).scrollIntoViewIfNeeded();
    await capture("intention/inline-repair-preview");
    verification.push({name:"Monaco inline repair preview",status:"captured"});
  } else if (mode==="--dark-states") {
    await page.addInitScript(()=>localStorage.setItem("intentforge.theme","dark"));
    await open("/");
    await page.locator(".landing-finish").scrollIntoViewIfNeeded();
    await wait(440);
    await capture("dark-states/start-workbench");
    await open("/learn");
    await page.locator(".lesson-cards").scrollIntoViewIfNeeded();
    await capture("dark-states/lesson-cards");
    await research();
    await page.getByRole("group",{name:"Control-flow graph",exact:true}).scrollIntoViewIfNeeded();
    await wait(450);
    await capture("dark-states/control-flow");
    await button("AST").click();
    await page.getByText("Show syntax hierarchy",{exact:true}).click();
    await page.getByLabel("Find evidence node").fill("FunctionDefinition");
    await button("Next evidence match").click();
    await page.getByRole("img",{name:"Syntax hierarchy minimap"}).scrollIntoViewIfNeeded();
    await capture("dark-states/syntax-hierarchy");
    await button("Benchmarks").click();
    await heading("Benchmark explorer").waitFor();
    await page.getByRole("img",{name:"Behavioral benchmark chart"}).scrollIntoViewIfNeeded();
    await capture("dark-states/benchmark-chart");
    await addition();
    await button("Review Repair").click();
    await page.getByRole("dialog",{name:"Review source change"}).waitFor();
    await capture("dark-states/repair-review");
    verification.push({name:"dark populated states",theme:await page.locator("html").getAttribute("data-theme")});
  } else {
    await record("01-homepage",async()=>{
      await open("/");
      const pulse=page.locator(".particle-field canvas");
      await pulse.waitFor();
      const bounds=await pulse.boundingBox();
      if(bounds) {await page.mouse.move(bounds.x+bounds.width*.46,bounds.y+bounds.height*.5);await page.mouse.down();await page.mouse.up();}
      for(const name of ["AST","CFG","Dataflow","Intention"]) {
        const item=page.getByRole("group",{name:"Particle structures"}).getByRole("button",{name,exact:true});
        if (await item.count()) {await item.hover();await wait(320);}
      }
      await page.mouse.wheel(0,1600);await wait(450);
      await page.mouse.wheel(0,1500);await wait(400);
    });
    await record("02-navigation-themes",async()=>{
      await open("/");
      for (const name of ["Compiler","Intention","Research Lab","Learn"]) {await nav(name).click();await wait(300);}
      await button("Settings").click();
      for (const theme of ["dark","light","system"]) {await combo("Appearance").selectOption(theme);await wait(240);}
      await button("Close").click();
    });
    await record("02b-theme-transitions",async()=>{
      await page.emulateMedia({colorScheme:"light",reducedMotion:"no-preference"});
      await page.goto(base);
      await page.evaluate(()=>localStorage.setItem("intentforge.theme","system"));
      await open("/");
      await page.locator('canvas[data-running="true"]').waitFor();
      await page.emulateMedia({colorScheme:"dark",reducedMotion:"no-preference"});
      await page.locator("html[data-theme=dark]").waitFor();
      await wait(320);
      await nav("Research Lab").click();
      await button("Run Research Analysis").click();
      const graph=page.getByRole("group",{name:"Control-flow graph",exact:true});
      await graph.waitFor();
      await button("Zoom in").click();
      await page.emulateMedia({colorScheme:"light",reducedMotion:"no-preference"});
      await page.locator("html[data-theme=light]").waitFor();
      await wait(300);
    });
    await record("02c-interrupted-navigation-and-learning",async()=>{
      await page.emulateMedia({reducedMotion:"no-preference"});
      await open("/compiler");
      for (const name of ["Intention","Research Lab","Learn"]) {
        await nav(name).evaluate(link=>link.click());
        await wait(90);
      }
      await page.waitForFunction(()=>document.activeElement?.id==="workspace-main");
      await page.getByText("Interactive exercises",{exact:true}).click();
      const library=page.getByRole("region",{name:"Interactive exercise library"});
      await library.getByRole("button",{name:"Explore a syntax tree",exact:true}).click();
      await library.getByRole("button",{name:"Reveal hint",exact:true}).click();
      await library.getByRole("radio",{name:"VariableDeclaration",exact:true}).check();
      await library.getByRole("button",{name:"Check exercise",exact:true}).click();
      await library.getByText("Try again",{exact:true}).waitFor();
      await wait();
      await library.getByText("Authored explanation",{exact:true}).click();
      await library.getByRole("radio",{name:"BinaryExpression",exact:true}).check();
      await library.getByRole("button",{name:"Check exercise",exact:true}).click();
      await library.getByText("Correct",{exact:true}).waitFor();
      await library.getByText("1 / 8 exercises completed",{exact:true}).waitFor();
      await wait();
    });
    await record("03-execution",async()=>{
      await addition({trace:true});
      await page.getByText("Verified on supplied tests",{exact:true}).waitFor({timeout:15_000});
      await nav("Research Lab").click();
      const area=page.getByRole("region",{name:"Execution trace playback"});
      await area.waitFor();await area.getByRole("button",{name:"Next step",exact:true}).click();
      await capture("execution/exact-event");
      await area.getByRole("button",{name:"Next step",exact:true}).click();
      await area.getByRole("button",{name:"Previous step",exact:true}).click();
      await area.getByRole("combobox",{name:"Speed"}).selectOption("4");
      await area.getByRole("button",{name:"Play trace",exact:true}).click();
      await wait(530);
      await area.getByRole("button",{name:"Last event",exact:true}).click();
      await area.getByRole("button",{name:"First event",exact:true}).click();
    });
    await record("03b-arrays-and-runtime-fault",async()=>{
      const {region,execution}=await lessonRun("An exclusive loop bound");
      await seek(region,execution,row=>row.changes.some(change=>change.operation==="write" && change.name==="a" && change.index===2));
      await region.locator("details summary").filter({hasText:/a · int\[\]/}).click();
      await region.getByText("Last modified index", {exact:false}).waitFor();
      await region.getByText("Observed write at index", {exact:false}).scrollIntoViewIfNeeded();
      await capture("execution/array-and-variable-history");
      await region.getByRole("button",{name:"Jump to recorded fault",exact:true}).click();
      await region.getByText("ARRAY_BOUNDS",{exact:true}).first().waitFor();
      await capture("execution/runtime-fault");
    });
    await record("03c-recursive-frames",async()=>{
      const {region,execution}=await lessonRun("Recursive factorial");
      await region.getByRole("combobox",{name:"Input"}).selectOption("1");
      for(const event of execution.playback.events) {
        if(event.vector===1 && event.frame?.parent && event.changes.some(change=>change.storage==="parameter")) {
          const position=region.locator('input[type="range"]');
          const index=execution.playback.events.filter(row=>row.vector===1).indexOf(event);
          await position.focus();await position.press("Home");
          for(let count=0;count<index;count++) await position.press("ArrowRight");
          await region.getByText(/Depth 2/).scrollIntoViewIfNeeded();
          await capture("execution/recursive-call-stack");
          break;
        }
      }
      await region.getByRole("button",{name:"Last event",exact:true}).click();
    });
    await record("03d-lexical-execution",async()=>{
      await open("/intention");
      await changeSource("int f(){\n int value=1;\n if(value>0){\n  int value;\n  value=6;\n }\n value+=2;\n return value;\n}");
      await page.getByLabel("Function",{exact:true}).fill("f");
      await combo("Use for analysis").selectOption("examples");
      await page.getByText("Advanced Settings",{exact:true}).click();
      await page.getByLabel("Test cases (JSON)").fill('[{"args":[],"expected_return":3}]');
      await button("Import JSON").click();
      await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
      const response=page.waitForResponse(row=>row.request().method()==="POST" &&
        new URL(row.url()).pathname.endsWith("/v1/behavioral-verification"),{timeout:18_000});
      await button("Analyze Intention").click();
      const payload=await (await response).json();
      if (!payload.original?.execution?.playback) throw new Error("No recorded lexical execution");
      await nav("Research Lab").click();
      const region=page.getByRole("region",{name:"Execution trace playback"});
      await seek(region,payload.original.execution,row=>row.edge?.endsWith(":true"));
      await capture("execution/lexical-cfg-sync");
      await seek(region,payload.original.execution,row=>row.changes.some(change=>change.name==="value" && change.value===6));
      await region.locator("summary").filter({hasText:"declared on line 4"}).click();
      await capture("execution/shadowed-history");
      await region.getByRole("button",{name:/Event .* declare · Uninitialized/}).click();
      await combo("Speed").selectOption("4");
      await region.getByRole("button",{name:"Play trace",exact:true}).click();
      await region.getByLabel("Trace position").press("End");
      await region.getByLabel("Trace position").press("Home");
    });
    await record("04-research-graph",async()=>{
      await research();
      await page.getByRole("searchbox",{name:"Find node"}).fill("loop condition");
      await button("Next match").click();await wait();
      await capture("research/search-and-minimap");
      await combo("Layout").selectOption("horizontal");await wait();
      await capture("research/horizontal");
      const loop=page.locator('[data-cfg] [data-kind="loop_header"]').first();
      await combo("Loop region").selectOption(await loop.getAttribute("data-block"));
      await capture("research/collapsed");
      await combo("Loop region").selectOption("");
      await button("Focus control-flow graph").click();
      await page.keyboard.press("Escape");
      await button("Dataflow").click();await heading("Definition-to-use relationships").waitFor();
      await capture("research/dependencies");
    });
    await record("05-intention-evidence",async()=>{
      await addition();
      await page.getByText("Intention evidence",{exact:true}).click();
      await page.getByRole("group",{name:"Intention evidence graph"}).waitFor();
      await capture("intention/evidence");
      await button("List view").click();await wait();
      await button("Graph view").click();await wait();
      await button("Review Repair").click();
      await capture("intention/repair-review");
      await page.keyboard.press("Escape");
    });
    await record("06-editor",async()=>{
      await open("/compiler");await changeSource("int f(int a) {\n int x = a+2;\n return x;\n}");
      await button("Analyze Code").click();
      await page.getByText("1 scoped reference · first use",{exact:true}).first().waitFor();
      await page.getByText("Editor tools",{exact:true}).click();
      await button("Minimap").click();await button("Toggle line bookmark").click();
      await capture("compiler/editor-tools");
      await button("Settings").click();
      await page.getByRole("checkbox",{name:"Save source and authored expectations on this browser"}).check();
      await capture("compiler/local-recovery");
      await button("Clear saved draft").click();await button("Close").click();
    });
    await record("07-repair-history",async()=>{
      await addition();await button("Keep Original").click();
      await page.getByText(/Repair history \d+ events/).click();
      const timeline=page.getByRole("region",{name:"Repair timeline"});await timeline.waitFor();
      await timeline.getByRole("button",{name:/Original retained/}).click();
      await capture("intention/history");
      await button("Restore snapshot").click();await wait();
      await button("Analyze Intention").click();await heading("Suggested Fixes").waitFor();
    });
    await record("08-learning",async()=>{
      await open("/learn");await page.getByText("Interactive exercises",{exact:true}).click();
      await button("Predict control flow").click();
      await button("Reveal hint").click();
      await page.getByRole("radio",{name:"2",exact:true}).check();await button("Check exercise").click();
      await page.getByText("Correct",{exact:true}).waitFor();
      await page.getByText("Authored explanation",{exact:true}).click();
      await capture("learn/cfg-feedback");
      await button("Open in workspace").click();await wait();
    });
    await record("09-dashboard",async()=>{
      await open("/research");await button("Benchmarks").click();
      await combo("Benchmark dataset").selectOption("diagnostic");
      await combo("Defect family").selectOption("recursive-argument-order");
      await combo("Chart metric").selectOption("exact");await wait();
      await combo("Inspect failed case").selectOption("shipped-13/gcd-argument-order");
      await page.getByText("Ablation comparison",{exact:true}).click();
      await capture("research/benchmark-dashboard");
      for (const kind of ["CSV","JSON","SVG","PNG"]) {
        const download=evidence.pages()[0].waitForEvent("download",{timeout:8000});
        await button("Export "+kind).click();
        const file=await download;
        await mkdir(path.join(root,"research-exports"),{recursive:true});
        await file.saveAs(path.join(root,"research-exports",file.suggestedFilename()));
      }
    });
    await record("04b-call-argument-groups",async()=>{
      await open("/research");
      await changeSource("int inc(int n){return n+1;}\nint f(int n){int value=inc(\n  n\n);return value;}");
      await button("Run Research Analysis").click();
      await button("Program Relationships").click();
      await combo("Relationship function").selectOption("f");
      await page.getByText("Show call and argument graph",{exact:true}).click();
      const calls=page.getByRole("region",{name:"Call and argument graph",exact:true});
      await calls.getByRole("button",{name:"Argument 1 → n",exact:true}).click();
      await calls.getByRole("button",{name:"Source line 3",exact:true}).scrollIntoViewIfNeeded();
      await capture("research/argument-source");
      await calls.getByRole("button",{name:/From inc · parameter mapping/}).click();
      await calls.getByRole("button",{name:"Collapse arguments",exact:true}).press("Enter");
      await calls.getByRole("button",{name:"inc · 1 hidden",exact:true}).waitFor();
      await capture("research/collapsed-call-arguments");
      await calls.getByRole("button",{name:"Expand arguments",exact:true}).press("Enter");
      await calls.getByRole("button",{name:"Argument 1 → n",exact:true}).waitFor();
    });
    await record("04c-dependency-components",async()=>{
      await open("/research");
      await changeSource("int shared;\nint inc(int n){shared=n;return shared;}\nint f(int n){int out=inc(n);return out;}");
      await button("Run Research Analysis").click();
      await button("Program Relationships").click();
      await combo("Relationship function").selectOption("f");
      await page.getByText("Show call and argument graph",{exact:true}).click();
      const calls=page.getByRole("region",{name:"Call and argument graph"});
      await calls.getByRole("button",{name:"Global shared",exact:true}).click();
      await calls.getByRole("button",{name:"From f · possible global read and write",exact:true}).scrollIntoViewIfNeeded();
      await capture("research/global-dependencies");
      await calls.getByRole("button",{name:"inc",exact:true}).click();
      await calls.getByRole("button",{name:"Follow call to inc",exact:true}).click();
      await button("Dataflow").click();
      await page.getByText("Show dependency graph",{exact:true}).click();
      const dependency=page.getByRole("region",{name:"Dependency graph"});
      await dependency.getByLabel("Collapse dependency component").selectOption({index:1});
      await dependency.getByRole("button",{name:"Expand dependency component",exact:true}).scrollIntoViewIfNeeded();
      await capture("research/dependency-component");
      await dependency.getByRole("button",{name:"Expand dependency component",exact:true}).click();
    });
    await record("04d-scoped-dataflow",async()=>{
      await open("/research");
      await changeSource("int f(int n){\n int x=0;\n if(n>0){\n  int x=2;\n  n+=x;\n } else { x=3; }\n return x;\n}\nint g(int value){return f(value);}");
      await button("Run Research Analysis").click();
      await button("Dataflow").click();
      await combo("Dataflow function").selectOption("f");
      const binding=combo("Lexical binding");
      const outer=await binding.getByRole("option",{name:/^x · declaration line 2 ·/}).getAttribute("value");
      await binding.selectOption(outer);
      await page.getByRole("checkbox",{name:"Return uses only"}).check();
      const table=page.getByRole("table",{name:"Reaching definitions",exact:true});
      await table.getByRole("button",{name:/· line 6$/}).click();
      await table.scrollIntoViewIfNeeded();
      await capture("research/lexical-reaching-definitions");
      const inner=await binding.getByRole("option",{name:/^x · declaration line 4 ·/}).getAttribute("value");
      await binding.selectOption(inner);
      await page.getByText("No reaching definitions recorded for this selection.").waitFor();
      await wait(320);
      await combo("Dataflow function").selectOption("g");
      await table.getByRole("rowheader",{name:"value",exact:true}).waitFor();
    });
    await record("04e-dense-graph",async()=>{
      await open("/research");
      const branches=Array.from({length:7},(_,index)=>`  if(n>${index}) total+=n; else total-=n;`);
      await changeSource([
        "int dense(int n){", "  int total=0;", ...branches,
        "  for(int i=0;i<n;i++){ if(i==3)continue; total+=i; }",
        "  while(n>0){ if(n==2)break; total+=n; n--; }",
        "  return total;", "}", "int helper(int n){return n;}",
      ].join("\n"));
      await button("Run Research Analysis").click();
      await combo("Graph function").selectOption("dense");
      await page.getByLabel("Find node").fill("n==2");
      await button("Next match").click();
      await combo("Layout").selectOption("horizontal");
      const graph=page.getByRole("group",{name:"Control-flow graph",exact:true});
      await button("Center selected").click();
      await graph.scrollIntoViewIfNeeded();
      await wait(500);
      await capture("research/dense-graph-routing");
      await combo("Loop region").selectOption({index:1});
      await graph.locator('[data-kind="group"]').waitFor();
      await wait(260);
      await combo("Loop region").selectOption("");
      await combo("Graph function").selectOption("helper");
    });
    await record("05b-evidence-inspection",async()=>{
      await addition();
      await page.getByText("Intention evidence",{exact:true}).click();
      const graph=page.getByRole("group",{name:"Intention evidence graph"});
      await graph.getByRole("button",{name:/^Requirement ·/}).press("Enter");
      const inspector=page.getByRole("region",{name:"Selected intention evidence"});
      await inspector.getByRole("button",{name:/^requires ·/}).first().click();
      await graph.getByRole("button",{name:/^Candidate ·/}).first().click();
      await inspector.getByText("Behavior remains unverified for this candidate.",{exact:true}).waitFor();
      await graph.scrollIntoViewIfNeeded();
      await wait(450);
      await capture("intention/semantic-evidence-states");
      await button("List view").click();
      await inspector.getByRole("button",{name:/^changes · Proposed edit location/}).click();
      await inspector.getByLabel("Source excerpt").waitFor();
      await inspector.getByRole("button",{name:/^Source line/}).click();
      await capture("intention/semantic-evidence-source");
    });
    await record("11-semantic-research",async()=>{
      await open("/learn");
      await button("Try Example: Addition or subtraction?").click();
      await page.getByText("Advanced Settings",{exact:true}).click();
      await page.getByRole("checkbox",{name:"Include experimental semantic evidence"}).check();
      await button("Analyze Intention").click();
      await page.getByText("Intention evidence",{exact:true}).click();
      const experiment=page.getByRole("region",{name:"Experimental semantic search",exact:true});
      await experiment.getByText("Source-grounded hypotheses",{exact:true}).click();
      await experiment.getByText("Candidate 1 · 1 edits",{exact:true}).click();
      await experiment.scrollIntoViewIfNeeded();
      await wait(350);
      await capture("intention/semantic-experiment");
      await nav("Research Lab").click();
      await button("Benchmarks").click();
      await combo("Benchmark dataset").selectOption("development");
      await combo("Benchmark cohort").selectOption("selection · mutations");
      await capture("research/authored-semantic-selection");
      await combo("Benchmark dataset").selectOption("extension");
      await capture("research/documented-guava-extension");
      await combo("Benchmark dataset").selectOption("primeCache");
      await combo("Benchmark profile").selectOption("semantic-v2");
      await combo("Inspect failed case").selectOption("semantic-v2/sympy-prime-cache/documented-defects");
      await capture("research/documented-sympy-extension");
      await combo("Benchmark dataset").selectOption("bitWidth");
      await combo("Benchmark profile").selectOption("semantic-v2");
      await combo("Inspect failed case").selectOption("semantic-v2/boltons-bit-width/documented-defects");
      await capture("research/documented-boltons-extension");
      await combo("Benchmark dataset").selectOption("contractualDevelopment");
      await combo("Benchmark cohort").selectOption("selection · mutations");
      await combo("Chart metric").selectOption("top");
      await capture("research/contractual-v3-selection");
    });
    await record("12-contractual-experiment",async()=>{
      await open("/intention");
      await changeSource("int offset(int n){return n-1;}");
      await combo("Use for analysis").selectOption("explicit");
      await page.getByLabel("Function",{exact:true}).fill("offset");
      await page.getByLabel("Return expression").fill("n+1");
      await page.getByText("Advanced Settings",{exact:true}).click();
      await page.getByRole("checkbox",{name:"Include experimental semantic evidence"}).check();
      await page.getByLabel("Input domain (JSON)").fill('[{"minimum":4,"maximum":8}]');
      await page.getByLabel("Partial inputs (JSON)").fill("[[6]]");
      await button("Analyze Intention").click();
      await page.getByText("Intention evidence",{exact:true}).click();
      const evidence=page.getByRole("region",{name:"Experimental semantic search"});
      await evidence.getByText("Candidate 1 · 1 edits",{exact:true}).click();
      await evidence.getByText("Input 6 · original static prediction 5",{exact:true}).scrollIntoViewIfNeeded();
      await capture("intention/contractual-experiment");
    });
    await record("13-motion-interruptions",async()=>{
      await page.emulateMedia({reducedMotion:"no-preference"});
      await research();
      await button("Zoom in").click();
      await button("Fit graph").click();
      await wait(100);
      await button("Zoom in").click();
      await button("Benchmarks").click();
      await combo("Benchmark dataset").selectOption("tickDifference");
      const metric=combo("Chart metric");
      await metric.selectOption("alerts");
      const chart=page.getByRole("img",{name:"Behavioral benchmark chart"});
      await chart.scrollIntoViewIfNeeded();
      await wait();
      await metric.selectOption("abstention");
      await wait(90);
      await metric.selectOption("alerts");
      await wait();
      await addition();
      const diff=page.locator("#active-repair-diff");
      await diff.scrollIntoViewIfNeeded();
      await diff.getByRole("button",{name:"Unified",exact:true}).click();
      await diff.getByRole("button",{name:"More context",exact:true}).click();
      await diff.getByRole("button",{name:"Side by side",exact:true}).click();
      await wait();
      await open("/learn");
      await page.getByText("Interactive exercises",{exact:true}).click();
      const exercise=page.getByRole("region",{name:"Interactive exercise library"});
      await exercise.getByRole("button",{name:"Identify a lexical error",exact:true}).click();
      await exercise.getByRole("button",{name:"Check exercise",exact:true}).click();
      await exercise.getByRole("button",{name:/Go to source line/}).click();
      await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Mini-C source editor");
    });
    await record("10-accessibility",async()=>{
      await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:"reduce"});
      await open("/");await page.keyboard.press("Tab");
      await button("Open navigation").click();
      await nav("Research Lab").click();await wait();
      await page.route("**/api/health",route=>route.abort());
      await open("/compiler");
      await page.getByText("The backend is offline.",{exact:false}).waitFor();
      await capture("mobile/offline");
      await page.unroute("**/api/health");
      await page.setViewportSize({width:1440,height:900});
    });
  }
  const verify=path.join(root,"verification");
  await mkdir(verify,{recursive:true});
  const filter=process.env.INTENTFORGE_CAPTURE_FILTER;
  const report=mode==="--screenshots" ? "viewport-captures.json" : mode==="--inline-preview" ? "inline-preview.json" : mode==="--dark-states" ? "dark-states.json" : filter ? `motion-${filter}.json` : "motion-captures.json";
  await writeFile(path.join(verify,report),JSON.stringify(verification,null,2)+"\n");
  if (verification.some(row=>row.status==="failed" || row.contentWidth>row.width)) process.exitCode=1;
} finally {
  await browser.close();
}
