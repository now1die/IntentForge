import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const root = resolve(process.argv[3] ?? "audit/phase14_5");
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const pages = [["/","home"],["/compiler","compiler"],["/intention","intention"],["/research","research"],["/learn","learn"]];
const problems = [];
const report = {userAgent:"", viewports:[], measured:[], consoleErrors:problems};

async function screenshot(page, category, name, settle = true, fullPage = false) {
  const directory = join(root,"screenshots",category);
  await mkdir(directory,{recursive:true});
  await page.evaluate(async(wait)=>{
    await document.fonts.ready;
    if (!wait) return;
    const finite = document.getAnimations().filter(animation=>animation.effect?.getTiming().iterations!==Infinity);
    await Promise.race([
      Promise.allSettled(finite.map(animation=>animation.finished)),
      new Promise(resolve=>setTimeout(resolve,850)),
    ]);
  },settle);
  await page.screenshot({path:join(directory,`${name}.jpg`),type:"jpeg",quality:78,fullPage});
}

async function open(page,url) {
  await page.goto(new URL(url,base).href);
  await page.locator(".product h1").waitFor();
  if (url === "/") await page.locator("canvas[data-frame]").waitFor();
  else if (url === "/learn") await page.locator(".lesson-cards").waitFor();
  else await page.locator(".source-editor .view-lines").waitFor();
  if (url === "/research") await page.locator(".research-controls").waitFor();
}

const scroll=(page,top)=>page.evaluate(y=>scrollTo({top:y,behavior:"instant"}),top);
const primary=page=>page.getByRole("navigation",{name:"Primary navigation"});
const nav=(page,label)=>primary(page).getByRole("link",{name:label,exact:true}).click();
const captureDelay=(page,ms=280)=>page.waitForTimeout(ms);

async function perf(page, name) {
  const result=await page.evaluate(async()=>{
    const samples=[];
    const longTasks=window.__forgeLongTasks ?? [];
    let previous=performance.now();
    const start=previous;
    await new Promise(resolve=>{
      const frame=now=>{
        samples.push(now-previous);
        previous=now;
        if (now-start<1300) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
    const ordered=samples.sort((a,b)=>a-b);
    const navigation=performance.getEntriesByType("navigation")[0];
    const assets=performance.getEntriesByType("resource");
    return {
      frames:samples.length,
      longTasks:longTasks.length,
      medianFrameMs:Number(ordered[Math.floor(ordered.length/2)].toFixed(2)),
      p95FrameMs:Number(ordered[Math.floor(ordered.length*.95)].toFixed(2)),
      responseMs:Math.round(navigation.responseEnd),
      scripts:assets.filter(resource=>resource.name.endsWith(".js")).length,
      monacoLoaded:assets.some(resource=>resource.name.includes("CodeEditor")&&!resource.name.endsWith(".css")),
      researchLoaded:assets.some(resource=>/\/Research-.*\.js$/.test(resource.name)),
      particleFrame:Number(document.querySelector("canvas")?.dataset.frame ?? 0),
      particleDrawMs:Number(document.querySelector("canvas")?.dataset.renderMs ?? 0),
      particleCount:Number(document.querySelector("canvas")?.dataset.particles ?? 0),
      heapUsedBytes:performance.memory?.usedJSHeapSize ?? null,
    };
  });
  report.measured.push({name,...result});
}

async function recording(page,name,run) {
  const client=await page.context().newCDPSession(page);
  const temp=await mkdtemp(join(tmpdir(),"forge-motion-"));
  const output=join(root,"animations");
  await mkdir(output,{recursive:true});
  const frames=[];
  const writes=[];
  client.on("Page.screencastFrame",frame=>{
    const path=join(temp,`frame-${frames.length}.jpg`);
    frames.push({path,time:frame.metadata.timestamp ?? Date.now()/1000});
    writes.push(writeFile(path,frame.data,"base64"));
    void client.send("Page.screencastFrameAck",{sessionId:frame.sessionId}).catch(()=>{});
  });
  try {
    await client.send("Page.startScreencast",{format:"jpeg",quality:55,maxWidth:900,maxHeight:650,everyNthFrame:2});
    await run();
    await captureDelay(page,350);
    await client.send("Page.stopScreencast");
    await Promise.all(writes);
    assert(frames.length>4,`Insufficient frames for ${name}`);
    const manifest=frames.map((frame,index)=>`file '${frame.path}'\nduration ${Math.max(.025,(frames[index+1]?.time ?? frame.time+.1)-frame.time).toFixed(3)}`).join("\n");
    const list=join(temp,"frames.txt");
    await writeFile(list,manifest+"\n");
    const encode=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","concat","-safe","0","-i",list,
      "-vf","fps=20,scale=trunc(iw/2)*2:trunc(ih/2)*2","-pix_fmt","yuv420p","-c:v","libx264","-crf","27",
      "-movflags","+faststart",join(output,`${name}.mp4`)],{encoding:"utf8"});
    if(encode.status!==0) throw new Error(encode.stderr||encode.error?.message);
    console.log(name,frames.length,"timestamped browser frames");
  } finally {
    await client.detach().catch(()=>{}); // A crashed browser may already have closed the session.
    await rm(temp,{recursive:true,force:true});
  }
}

try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  await page.addInitScript(()=>{
    window.__forgeLongTasks=[];
    new PerformanceObserver(list=>window.__forgeLongTasks.push(...list.getEntries())).observe({type:"longtask",buffered:true});
  });
  report.userAgent=await page.evaluate(()=>navigator.userAgent);
  page.on("pageerror",error=>problems.push(error.message));
  page.on("console",message=>{if(message.type()==="error") problems.push(message.text());});
  if (process.argv.includes("--startup")) {
    // Network control keeps a real module pending for the duration of this fixture.
    let release=()=>{};
    const held=new Promise(resolve=>{release=resolve;});
    await page.route(/\/src\/App\.tsx(?:\?|$)|\/assets\/App-[^/]+\.js$/,async route=>{await held;await route.continue();});
    const frames=await page.context().newCDPSession(page);
    await frames.send("Network.enable");
    await frames.send("Network.setCacheDisabled",{cacheDisabled:true});
    await frames.detach();
    await recording(page,"startup",async()=>{
      await page.goto(base,{waitUntil:"domcontentloaded"});
      await page.getByRole("status",{name:"Loading IntentForge"}).waitFor();
      await screenshot(page,"startup","gathering",false);
      await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector(".startup-braces")).opacity)>.88);
      await screenshot(page,"startup","formation",false);
      await page.waitForFunction(()=>getComputedStyle(document.querySelector(".startup-brand")).opacity==="1");
      await screenshot(page,"startup","wordmark",false);
      release();
      await primary(page).waitFor();
      if (await page.locator(".startup-exit").count()) await screenshot(page,"startup","departure",false);
      await captureDelay(page,560);
    });
  } else if (process.argv.includes("--offline")) {
    // Use a local preview whose upstream API port is deliberately unserved.
    await open(page,"/compiler");
    await page.getByRole("status").filter({hasText:"The backend is offline."}).waitFor();
    await screenshot(page,"states","backend-offline");
    await nav(page,"Learn");
    await page.getByRole("searchbox",{name:"Search examples"}).fill("no matching example");
    await screenshot(page,"states","learn-empty");
  } else if (process.argv.includes("--candidates")) {
    await open(page,"/learn");
    await recording(page,"candidate-switching",async()=>{
      await page.getByText("Backend connected",{exact:true}).first().waitFor();
      await page.getByRole("button",{name:"Try Example: Ambiguous interpolation repair",exact:true}).click();
      await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
      const next=page.getByRole("button",{name:"Next candidate",exact:true});
      await next.waitFor();
      await screenshot(page,"desktop","intention-ambiguous");
      await next.click();
      await screenshot(page,"desktop","intention-alternative");
      await page.getByRole("button",{name:"Review Repair",exact:true}).click();
      assert(await page.getByRole("button",{name:"Apply Reviewed Repair",exact:true}).isDisabled());
    });
  } else if (process.argv.includes("--trace")) {
    await open(page,"/learn");
    await recording(page,"restricted-trace",async()=>{
      await page.getByText("Backend connected",{exact:true}).first().waitFor();
      await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
      await page.getByText("Restricted worker ready",{exact:true}).waitFor();
      await page.getByText("Advanced Settings",{exact:true}).click();
      await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
      await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
      await page.getByText("Verified on supplied tests",{exact:true}).waitFor();
      await page.getByText("Verification Results",{exact:true}).click();
      await screenshot(page,"desktop","intention-verified");
      await nav(page,"Research Lab");
      const playback=page.getByRole("region",{name:"Execution trace playback"});
      await playback.getByRole("button",{name:"Next step",exact:true}).click();
      await screenshot(page,"research","worker-trace");
      await playback.getByRole("button",{name:/^(Play|Replay) trace$/}).click();
      await captureDelay(page,1550);
    });
  } else {
    const measureOnly=process.argv.includes("--measure");
    const desktopOnly=measureOnly || process.argv.includes("--desktop");
    await open(page,"/");
    await perf(page,"homepage with active sculpture");
    if (!desktopOnly) await screenshot(page,"desktop","full-homepage",true,true);
    for (const [width,height] of [[1920,1080],[1440,900],[1280,800],[768,1024],[390,844]]) {
      await page.setViewportSize({width,height});
      for (const [path,name] of pages) {
        await open(page,path);
        const documentWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
        assert(documentWidth<=width,`${name}: ${documentWidth}px content at ${width}px`);
        if (!desktopOnly) await screenshot(page,`viewport-${width}`,name);
        report.viewports.push({name,width,height,documentWidth});
      }
    }
    if (!desktopOnly) {
      await page.setViewportSize({width:1440,height:900});
      await open(page,"/");
      await recording(page,"homepage",async()=>{
        await captureDelay(page,550);
        await screenshot(page,"navigation","000");
        const field=await page.locator(".particle-field").boundingBox();
        assert(field);
        await page.mouse.move(field.x+field.width*.32,field.y+field.height*.40);
        await page.mouse.move(field.x+field.width*.55,field.y+field.height*.52,{steps:2});
        await page.mouse.click(field.x+field.width*.55,field.y+field.height*.52);
        await captureDelay(page,490);
        for (const label of ["AST","CFG","Intention","Repair"]) {
          await page.getByRole("group",{name:"Particle structures"}).getByRole("button",{name:label,exact:true}).focus();
          await page.waitForFunction(target=>{
            const data=document.querySelector("canvas")?.dataset;
            return data?.shape===target && Number(data.morphError)<1.5;
          },label);
          await screenshot(page,"states",`particles-${label.toLowerCase()}`);
        }
        await page.keyboard.press("Escape");
        for(const position of [30,60,90,120,0]) {
          await scroll(page,position);
          await captureDelay(page,145);
          await screenshot(page,"navigation",position===0 ? "returned" : String(position).padStart(3,"0"));
        }
        const chapterPositions=await page.locator(".story-rail article").evaluateAll(elements=>
          elements.map(element=>Math.max(0,element.getBoundingClientRect().top+scrollY-innerHeight*.42)));
        const featureTop=await page.locator("#capabilities").evaluate(element=>element.getBoundingClientRect().top+scrollY);
        for(const position of [featureTop-360,featureTop-20,featureTop+240,...chapterPositions]) {
          await page.evaluate(top=>scrollTo({top,behavior:"smooth"}),position);
          await captureDelay(page,570);
        }
        await page.locator("#walkthrough").getByRole("button",{name:/Intention mismatch/}).click();
        await captureDelay(page,290);
        await page.locator("#walkthrough").getByRole("button",{name:/Explicit review/}).click();
        await page.getByRole("button",{name:"Approve example repair"}).click();
        await captureDelay(page,600);
        await page.locator(".landing-footer").scrollIntoViewIfNeeded();
      });
    }
    if (!measureOnly) {
      await page.setViewportSize({width:1440,height:900});
      await open(page,"/");
      await recording(page,"workspaces",async()=>{
        await nav(page,"Compiler");
        await page.getByRole("button",{name:"Open command palette",exact:true}).click();
        await screenshot(page,"desktop","command-palette");
        await page.getByRole("dialog",{name:"Search commands"}).getByRole("button",{name:"Close",exact:true}).click();
        await page.locator(".command-palette").waitFor({state:"hidden"});
        const divider=page.getByRole("separator",{name:"Resize source panel"});
        await divider.focus();
        await divider.press("ArrowRight");
        await screenshot(page,"desktop","compiler-resized");
        await page.getByRole("button",{name:"Focus source editor",exact:true}).click();
        await screenshot(page,"desktop","editor-focus");
        await page.getByRole("button",{name:"Exit focus mode",exact:true}).click();
        await page.getByRole("dialog",{name:"Source editor",exact:true}).waitFor({state:"hidden"});
        await page.getByRole("button",{name:"Analyze Code",exact:true}).click();
        await page.getByRole("heading",{name:"Compilation Successful",exact:true}).waitFor();
        await screenshot(page,"desktop","compiler-success");
        for(const label of ["Tokens","AST","Symbols","Diagnostics","Fixes","Overview"]) {
          const tab=page.getByRole("tab",{name:new RegExp(`^${label}`)});
          await tab.click();
          await screenshot(page,"desktop",`compiler-${label.toLowerCase()}`);
        }
        await nav(page,"Learn");
        await page.getByRole("searchbox",{name:"Search examples"}).fill("semicolon");
        const lesson=page.locator("[data-lesson]").filter({has:page.getByRole("heading",{name:"Missing semicolon",exact:true})});
        await page.getByRole("heading",{name:"Examples Library (1)",exact:true}).waitFor();
        await lesson.getByText("Preview source",{exact:true}).click();
        await screenshot(page,"desktop","learn-filtered-preview");
        await page.getByRole("button",{name:"Try Example: Missing semicolon",exact:true}).click();
        await page.locator(".compile-issues button").first().waitFor();
        await page.locator(".compile-issues button").first().click();
        await screenshot(page,"desktop","compiler-diagnostic");
        await page.getByRole("button",{name:"Find compiler fixes"}).first().click();
        await page.getByRole("tab",{name:"Fixes",exact:true}).waitFor();
        await page.getByText("Choose how to correct your code",{exact:true}).waitFor({state:"hidden"});
        await screenshot(page,"desktop","compiler-correction");
        await nav(page,"Learn");
        await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
        await page.getByRole("heading",{name:"Test Cases (3)"}).waitFor();
        await screenshot(page,"desktop","intention-expectations");
        await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
        await page.getByRole("button",{name:"Review Repair",exact:true}).waitFor();
        await page.locator(".intent-result [role=status]").waitFor({state:"hidden"});
        await scroll(page,0);
        await screenshot(page,"desktop","intention-candidate");
        await page.getByRole("button",{name:"Unified",exact:true}).click();
        await screenshot(page,"desktop","intention-unified");
        await page.getByRole("button",{name:"Review Repair",exact:true}).click();
        await screenshot(page,"desktop","intention-review");
        const apply=page.getByRole("button",{name:"Apply Reviewed Repair",exact:true});
        if(await apply.isEnabled()) {
          await apply.click();
          await page.waitForFunction(()=>document.querySelector(".source-editor .view-lines")?.textContent.match(/a\s*\+\s*b/));
          await screenshot(page,"desktop","intention-approved");
        } else await page.getByRole("button",{name:"Cancel",exact:true}).click();
        await nav(page,"Research Lab");
        await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
        const graph=page.getByRole("group",{name:"Control-flow graph"});
        await graph.waitFor();
        const exit=graph.getByRole("button",{name:/Exit/});
        await exit.hover();
        await exit.click();
        await screenshot(page,"research","cfg-selected");
        await page.getByRole("button",{name:"Zoom in",exact:true}).click();
        const bounds=await graph.boundingBox();
        assert(bounds);
        await page.mouse.move(bounds.x+bounds.width-20,bounds.y+bounds.height*.45);
        await page.mouse.down();
        await page.mouse.move(bounds.x+bounds.width-78,bounds.y+bounds.height*.38,{steps:5});
        await page.mouse.up();
        await screenshot(page,"research","cfg-pan-and-zoom");
        await page.getByRole("button",{name:"Fit graph",exact:true}).click();
        for(const label of ["AST","Program State","Dataflow","Program Relationships","Candidate Evidence","Verification Results","Benchmarks","Ablation Studies"]) {
          await page.getByRole("group",{name:"Research sections"}).getByRole("button",{name:label,exact:true}).click();
          await captureDelay(page,180);
          await screenshot(page,"research",label.toLowerCase().replaceAll(" ","-"));
        }
      });
      await open(page,"/research");
      await recording(page,"research-graph",async()=>{
        const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
        await editor.focus();
        await page.keyboard.press("Control+a");
        await page.keyboard.insertText("int total(int n) {\n    int sum = 0;\n    for (int i = 0; i < n; i++) {\n        sum += i;\n    }\n    return sum;\n}");
        await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
        const graph=page.getByRole("group",{name:"Control-flow graph"});
        await graph.getByRole("button",{name:/Loop condition/}).click();
        await screenshot(page,"research","loop-condition");
        await page.getByRole("button",{name:"Focus control-flow graph",exact:true}).click();
        await screenshot(page,"research","graph-focus");
        await page.getByRole("button",{name:"Zoom in",exact:true}).click();
        await captureDelay(page,270);
        await page.getByRole("button",{name:"Fit graph",exact:true}).click();
        await page.keyboard.press("Escape");
        await screenshot(page,"research","graph-legend");
      });
    }
    await page.setViewportSize({width:1440,height:900});
    await open(page,"/");
    await scroll(page,1600);
    const frame=page.locator("canvas[data-running=false]");
    await frame.waitFor({state:"attached"});
    await perf(page,"homepage offscreen sculpture");
    await open(page,"/compiler");
    await perf(page,"loaded compiler");
    const source=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
    await source.focus();
    const typingStart=performance.now();
    await page.keyboard.press("Control+Home");
    await page.keyboard.insertText("//measurementProbe\n");
    await page.waitForFunction(()=>document.querySelector(".source-editor .view-lines")?.textContent.includes("measurementProbe"));
    report.typingSampleMs=Math.round(performance.now()-typingStart);
    await open(page,"/learn");
    await perf(page,"cold Learn");
    const transitions=[];
    for (const [label,ready] of [["Compiler",".source-editor .view-lines"],["Research Lab",".research-controls"],["Learn",".lesson-cards"]]) {
      const started=performance.now();
      await nav(page,label);
      await page.locator(ready).waitFor();
      transitions.push({destination:label,ms:Math.round(performance.now()-started)});
    }
    report.routeTransitionSample=transitions;
    await writeFile(join(root,"browser-measurements.json"),JSON.stringify(report,null,2)+"\n");
    assert.equal(problems.length,0,problems.join("\n"));
  }
} finally { await browser.close(); }
