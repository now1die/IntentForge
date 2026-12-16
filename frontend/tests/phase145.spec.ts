import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const header = (page:Page) => page.locator("header.product-header");
const nav = (page:Page) => page.getByRole("navigation",{name:"Primary navigation"});
const canvas = (page:Page) => page.locator(".particle-field canvas");

async function capture(page:Page, directory:string, name:string, fullPage=false) {
  const root=process.env.INTENTFORGE_PHASE145_CAPTURES;
  if(!root) return;
  const target=join(root,"screenshots",directory);
  await mkdir(target,{recursive:true});
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({ path:join(target,`${name}.jpg`), type:"jpeg", quality:82, fullPage });
}

function waitScroll(page:Page, offset:number) {
  return page.evaluate(y=>window.scrollTo({top:y,behavior:"instant"}),offset);
}

test("one continuous measured navbar morph and reversal", async ({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Understand what code means."})).toBeVisible();
  await page.evaluate(()=>Object.assign(window,{firstHeader:document.querySelector(".product-header")}));
  const measure=()=>header(page).evaluate(element=>{
    const style=getComputedStyle(element);
    return {width:element.getBoundingClientRect().width,radius:parseFloat(style.borderTopLeftRadius),
      blur:style.backdropFilter,shadow:style.boxShadow,
      same:element===(window as typeof window & {firstHeader:Element}).firstHeader,
      bodyTop:(document.querySelector(".landing-hero")?.getBoundingClientRect().top ?? 0)+scrollY};
  });
  const initial=await measure();
  await capture(page,"navigation","000");
  const widths=[initial.width];
  for (const y of [30,60,90,120]) {
    await waitScroll(page,y);
    await expect.poll(async()=>(await measure()).radius).toBeCloseTo(22*y/120,0);
    const result=await measure();
    expect(result.width).toBeLessThan(widths.at(-1)!);
    expect(result.same).toBe(true);
    expect(result.bodyTop).toBeCloseTo(initial.bodyTop,0);
    widths.push(result.width);
    await capture(page,"navigation",String(y).padStart(3,"0"));
  }
  expect((await measure()).blur).toBe("blur(14px)");
  expect((await measure()).shadow).not.toBe(initial.shadow);
  await waitScroll(page,0);
  await expect.poll(async()=>(await measure()).width).toBeCloseTo(initial.width,0);
  await expect(nav(page)).toHaveCount(1);
  await capture(page,"navigation","returned");
  await nav(page).getByRole("link",{name:"Compiler",exact:true}).click();
  await expect(page).toHaveURL(/\/compiler$/);
  expect((await measure()).same).toBe(true);
});

test("particle geometry responds to pointer, ripple, modes and visibility", async({page})=>{
  await page.goto("/");
  await nav(page).waitFor({timeout:15_000});
  const field=canvas(page);
  await expect(field).toHaveAttribute("data-shape","wave");
  const sample=()=>field.evaluate((element:HTMLCanvasElement)=>element.toDataURL());
  const first=await sample();
  await expect.poll(sample).not.toBe(first);
  const bounds=await field.boundingBox();
  if(!bounds) throw new Error("Particle canvas is missing");
  const x=bounds.x+bounds.width*.52,y=bounds.y+bounds.height*.47;
  await page.mouse.move(x,y);
  await expect.poll(async()=>Number(await field.getAttribute("data-deflection"))).toBeGreaterThan(.015);
  await capture(page,"states","hero-repulsion");
  await page.mouse.click(x,y);
  await expect(field).toHaveAttribute("data-ripple","true");
  await page.mouse.move(10,20);
  await expect.poll(async()=>Number(await field.getAttribute("data-deflection"))).toBeLessThan(.012);
  for (const mode of ["AST","CFG","Intention","Repair"]) {
    const button=page.getByRole("group",{name:"Particle structures"}).getByRole("button",{name:mode,exact:true});
    const wave=await sample();
    await button.focus();
    await expect(field).toHaveAttribute("data-shape",mode);
    await expect.poll(async()=>Number(await field.getAttribute("data-morph-error"))).toBeLessThan(1.5);
    await expect.poll(sample).not.toBe(wave);
    await expect(button).toHaveAttribute("aria-pressed","true");
    await button.press("Escape");
    await expect(field).toHaveAttribute("data-shape","wave");
  }
  await waitScroll(page,360);
  await expect.poll(async()=>Number(await field.getAttribute("data-dispersion"))).toBeGreaterThan(.15);
  await waitScroll(page,1200);
  await expect(field).toHaveAttribute("data-running","false");
  const paused=await field.getAttribute("data-frame");
  await page.waitForTimeout(125);
  await expect(field).toHaveAttribute("data-frame",paused!);
  await nav(page).getByRole("link",{name:"Compiler",exact:true}).click();
  await expect(field).toHaveCount(0);
});

test("landing features, sticky chapters and gated illustrative playback",async({page})=>{
  await page.goto("/");
  await expect(canvas(page)).toHaveAttribute("data-shape","wave");
  await capture(page,"desktop","home-hero");
  for(const feature of await page.locator(".landing-feature").all()){
    await feature.scrollIntoViewIfNeeded();
    await expect(feature).toHaveAttribute("data-revealed","true");
    await expect.poll(()=>feature.locator(".feature-visual").evaluate(node=>getComputedStyle(node,"::after").transform)).toBe("matrix(1, 0, 0, 1, 0, 0)");
  }
  await capture(page,"desktop","home-features");
  for(const label of ["Analyze the source","Describe expected behavior","Follow the evidence","Start with a working example"]){
    const chapter=page.locator(".story-rail article").filter({has:page.getByRole("heading",{name:label,exact:true})});
    await chapter.evaluate(node=>scrollTo(0,node.getBoundingClientRect().top+scrollY-innerHeight*.42));
    await expect(chapter).toHaveAttribute("data-current","true");
    await expect(page.locator(".story-preview")).toHaveCSS("position","sticky");
  }
  await capture(page,"desktop","home-story");
  const demo=page.locator("#walkthrough");
  await demo.getByRole("button",{name:"Play",exact:true}).click();
  await demo.getByRole("button",{name:"Pause",exact:true}).click();
  await expect(demo.getByRole("heading",{name:"Source code",exact:true})).toBeVisible();
  await demo.getByRole("button",{name:"Play",exact:true}).click();
  await expect(demo.getByRole("heading",{name:"Compiler analysis",exact:true})).toBeVisible({timeout:4200});
  await demo.getByRole("button",{name:/Explicit review/}).click();
  await expect(demo.getByRole("button",{name:/Behavioral verification/})).toBeDisabled();
  await demo.getByRole("button",{name:"Approve example repair"}).click();
  await expect(demo.getByRole("table")).toBeVisible();
  await capture(page,"desktop","home-demo");
  await demo.getByRole("button",{name:"Replay",exact:true}).click();
  await expect(demo.locator("pre")).toContainText("a - b");
  await expect(demo.getByRole("button",{name:/Behavioral verification/})).toBeDisabled();
  await page.locator(".landing-footer").scrollIntoViewIfNeeded();
  await capture(page,"desktop","home-footer");
  await waitScroll(page,0);
  await capture(page,"desktop","home-full",true);
});

test("startup pending and route loading keep meaningful status and navigation",async({page})=>{
  let releaseStartup=()=>{};
  const startup=new Promise<void>(resolve=>{releaseStartup=resolve;});
  await page.route(/\/src\/App\.tsx(?:\?|$)|\/assets\/App-[^/]+\.js$/,async route=>{await startup;await route.continue();});
  await page.goto("/",{waitUntil:"domcontentloaded"});
  const pending=page.getByRole("status",{name:"Loading IntentForge"});
  await expect(pending).toBeVisible();
  await capture(page,"states","startup");
  releaseStartup();
  await expect(nav(page)).toBeVisible();
  await expect(pending).toHaveCount(0);
  let releaseExamples=()=>{};
  const examples=new Promise<void>(resolve=>{releaseExamples=resolve;});
  await page.route(/\/src\/product\/Examples\.tsx(?:\?|$)|\/assets\/Examples-[^/]+\.js$/,async route=>{await examples;await route.continue();});
  await nav(page).getByRole("link",{name:"Learn",exact:true}).click();
  await expect(page.getByRole("status",{name:"Loading example library"})).toBeVisible();
  await expect(nav(page)).toBeVisible();
  await capture(page,"states","route-loading");
  releaseExamples();
  await expect(page.getByRole("region",{name:"Example library"})).toBeVisible();
});

test("shows only the destination analysis skeleton while the user switches workspaces",async({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  let releaseAnalysis=()=>{};
  const waiting=new Promise<void>(resolve=>{releaseAnalysis=resolve;});
  await page.route(/\/(?:analyze|v1\/intention-analysis)$/,async route=>{await waiting;await route.continue();});
  try {
    await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
    await expect(page.getByRole("status",{name:"Analyzing intention…"})).toBeVisible();
    await expect(page.locator("[data-destination=intention].route-loading i")).toHaveCount(3);
    await nav(page).getByRole("link",{name:"Research Lab",exact:true}).click();
    await expect(page.getByRole("status",{name:"Analyzing intention…"})).not.toBeVisible();
    await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
    await expect(page.locator(".research-center").getByText("Collecting evidence…",{exact:true})).toBeVisible();
    await expect(nav(page)).toBeVisible();
    releaseAnalysis();
    await expect(page.getByRole("group",{name:"Control-flow graph",exact:true})).toBeVisible();
    await expect(page.locator(".research-center").getByText("Collecting evidence…",{exact:true})).not.toBeVisible();
  } finally {
    releaseAnalysis();
  }
});

test("history paths and shared draft survive route changes",async({page})=>{
  await page.goto("/workbench");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int increment(int a) { return a + 1; }");
  const source=page.locator(".source-editor .view-lines");
  await nav(page).getByRole("link",{name:"Intention",exact:true}).click();
  await expect(source).toContainText("increment");
  await page.getByLabel("Use for analysis",{exact:true}).selectOption("explicit");
  await page.getByRole("textbox",{name:"Return expression"}).fill("a + 2");
  await nav(page).getByRole("link",{name:"Research Lab",exact:true}).click();
  await expect(page.locator(".monaco-editor")).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/intention$/);
  await expect(page.getByRole("textbox",{name:"Return expression"})).toHaveValue("a + 2");
  await page.goForward();
  await expect(page).toHaveURL(/\/research$/);
  await nav(page).getByRole("link",{name:"Learn",exact:true}).click();
  await expect(page.locator(".monaco-editor")).toHaveCount(0);
  await page.getByRole("button",{name:"Try Example: A correct program"}).click();
  await expect(page.getByRole("dialog",{name:"Replace edited source"})).toBeVisible();
  await page.getByRole("button",{name:"Cancel",exact:true}).click();
  await nav(page).getByRole("link",{name:"Compiler",exact:true}).click();
  await expect(source).toContainText("increment");
  await page.reload();
  await expect(page.getByRole("heading",{name:"Compiler",exact:true})).toBeVisible();
  await page.goto("/missing-workspace");
  await expect(page.getByRole("link",{name:"Return to IntentForge"})).toBeVisible();
});

test("rapid navigation preserves the toolbar, draft and destination focus",async({page})=>{
  await page.goto("/compiler");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int retained(){return 7;}");
  const primary=nav(page);
  const workbench=page.getByRole("main");
  await primary.evaluate(navigation=>navigation.setAttribute("data-original-navigation","true"));
  for (const name of ["Intention","Research Lab","Learn"]) {
    await primary.getByRole("link",{name,exact:true}).evaluate(link=>(link as HTMLAnchorElement).click());
  }
  await page.getByRole("link",{name:"IntentForge home"}).evaluate(link=>(link as HTMLAnchorElement).click());
  await expect(workbench).toHaveAttribute("data-destination","home");
  await expect(workbench).toBeFocused();
  await primary.getByRole("link",{name:"Compiler",exact:true}).press("Enter");
  await expect(workbench).toHaveAttribute("data-destination","compiler");
  await expect(workbench).toBeFocused();
  await expect(primary).toHaveAttribute("data-original-navigation","true");
  await expect(page.locator(".source-editor .view-lines")).toContainText("retained");
  await page.goBack();
  await expect(workbench).toHaveAttribute("data-destination","home");
  await expect(workbench).toBeFocused();
  await page.emulateMedia({reducedMotion:"reduce"});
  await primary.getByRole("link",{name:"Research Lab",exact:true}).press("Enter");
  await expect(workbench).toHaveAttribute("data-destination","research");
  await expect(workbench.locator(".product-intro")).toHaveCSS("animation-name","none");
  await expect(workbench).toBeFocused();
});

test("hands a homepage preview to its workspace caption without delaying navigation",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/");
  const preview=page.getByRole("link",{name:"Open Research Lab",exact:true});
  await preview.scrollIntoViewIfNeeded();
  // Pause the actual handoff at creation so browser scheduling cannot consume
  // its short duration before the test observes the transform and cancels it.
  await page.evaluate(()=>{
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(keyframes,options){
      const animation=animate.call(this,keyframes,options);
      if (this.classList.contains("workspace-key")) {
        animation.pause();
        animation.currentTime=0;
      }
      return animation;
    };
  });
  await preview.click();
  const main=page.getByRole("main");
  await expect(main).toHaveAttribute("data-destination","research");
  await expect(main).toBeFocused();
  const moving=await main.locator(".workspace-key").evaluate(node=>node.getAnimations().some(animation=>{
    const effect=animation.effect;
    if (!(effect instanceof KeyframeEffect)) return false;
    const [first,last]=effect.getKeyframes();
    return first.transform!==last.transform && animation.playState==="paused";
  }));
  expect(moving).toBe(true);
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect.poll(()=>main.locator(".workspace-key").evaluate(node=>node.getAnimations().length)).toBe(0);
});

test("Classic shares Light, Dark and System preferences without losing compiler state",async({page})=>{
  await page.emulateMedia({colorScheme:"light"});
  await page.goto("/classic");
  const appearance=page.getByLabel("Appearance");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int appearance_test(){return 5;}");
  await page.getByRole("button",{name:"Analyze",exact:true}).click();
  await expect(page.getByText("Analysis complete. All checks passed.",{exact:true})).toBeVisible();
  await page.getByRole("tab",{name:"Tokens",exact:true}).click();
  const tokens=page.getByRole("table",{name:"Compiler token stream"});
  await expect(tokens).toContainText("appearance_test");
  const surface=page.locator(".inspector-tabs-wrap").first();
  await appearance.selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await expect(surface).toHaveCSS("background-color","rgb(255, 255, 255)");
  await appearance.selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await expect(surface).toHaveCSS("background-color","rgb(25, 29, 30)");
  await expect(tokens).toContainText("appearance_test");
  await appearance.selectOption("system");
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await page.emulateMedia({colorScheme:"dark"});
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await expect(tokens).toContainText("appearance_test");
  await page.goto("/compiler");
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await expect(page.getByLabel("Appearance")).toHaveValue("system");
});

test("research tabs use live graph structure and preserve selection and view",async({page})=>{
  await page.goto("/research");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  const graph=page.getByRole("group",{name:"Control-flow graph"});
  const branch=graph.locator('[data-kind="branch"]').first();
  await expect(branch).toBeVisible();
  const id=await branch.getAttribute("data-block");
  const position=await branch.getAttribute("transform");
  await branch.hover();
  await expect(graph.locator(`[data-from="${id}"][data-linked="true"]`)).toHaveCount(2);
  await expect(graph.locator('[data-relation="successor"]')).toHaveCount(2);
  await expect(graph.locator('[data-relation="predecessor"]').first()).toBeVisible();
  await branch.click();
  await expect(branch).toHaveAttribute("transform",position!);
  const details=page.getByLabel("Selected block",{exact:true});
  await details.getByRole("button",{name:/Line/}).click();
  await expect(branch).toHaveAttribute("data-source","true");
  await capture(page,"research","cfg-selected");
  await page.getByRole("button",{name:"Zoom in",exact:true}).click();
  await expect(graph).toHaveAttribute("data-zoom","1.25");
  await capture(page,"research","cfg-zoom");
  const sections=page.getByRole("group",{name:"Research sections"});
  for (const label of ["AST","Program State","Dataflow","Program Relationships","Candidate Evidence","Verification Results","Benchmarks","Ablation Studies"]) {
    await sections.getByRole("button",{name:label,exact:true}).click();
    await expect(page.locator(".research-center").getByRole("heading",{name:label,exact:true})).toBeVisible();
    await capture(page,"research",label.toLowerCase().replaceAll(" ","-"));
  }
  await sections.getByRole("button",{name:"Control-flow graph",exact:true}).click();
  await expect(graph).toHaveAttribute("data-zoom","1.25");
  await expect(branch).toHaveAttribute("aria-pressed","true");
});

test("runtime trace playback uses a genuine isolated result",async({page})=>{
  test.skip(!process.env.INTENTFORGE_VM_SOCKET || process.env.INTENTFORGE_PRODUCT_PREVIEW==="1","Direct development worker required");
  let releaseCapability=()=>{};
  const capability=new Promise<void>(resolve=>{releaseCapability=resolve;});
  await page.route("**/api/v1/behavioral-verification/capability",async route=>{
    await capability;
    await route.continue();
  });
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  const run=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith("/v1/behavioral-verification") &&
    response.request().method()==="POST",{timeout:20_000});
  try {
    await expect(page.getByRole("heading",{name:"Suggested Fixes"})).toBeVisible();
    await expect(page.locator(".verification-summary")).toContainText("Checking restricted worker");
  } finally {
    releaseCapability();
  }
  const response=await run;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON().trace).toBe(true);
  await expect(page.getByText("Verified on supplied tests",{exact:true})).toBeVisible();
  await nav(page).getByRole("link",{name:"Research Lab",exact:true}).click();
  const playback=page.getByRole("region",{name:"Execution trace playback"});
  const step=playback.locator("code");
  await expect(step).toContainText("step");
  const before=await step.innerText();
  await playback.getByRole("button",{name:"Next step",exact:true}).click();
  await expect(step).not.toHaveText(before);
  await capture(page,"research","trace");
});

test("reduced-motion mobile controls and representative routes fit",async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
  const page=await context.newPage();
  try {
    await page.goto("/");
    const field=canvas(page);
    await expect(field).toHaveAttribute("data-running","false");
    await page.getByRole("group",{name:"Particle structures"}).getByRole("button",{name:"CFG",exact:true}).tap();
    await expect(field).toHaveAttribute("data-shape","CFG");
    await expect(header(page)).toHaveCSS("border-top-left-radius","0px");
    await capture(page,"mobile","home");
    for(const [name,path] of [["Compiler","compiler"],["Intention","intention"],["Research Lab","research"],["Learn","learn"]]){
      await page.getByRole("button",{name:"Open navigation",exact:true}).tap();
      await nav(page).getByRole("link",{name,exact:true}).tap();
      await expect(page).toHaveURL(new RegExp(`/${path}$`));
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await capture(page,"mobile",path);
    }
  } finally {await context.close();}
});

test("compiler pending and failed requests keep truthful states",async({page})=>{
  await page.goto("/compiler");
  await expect(page.getByText("Backend connected",{exact:true})).toBeVisible();
  let finish=()=>{};
  const held=new Promise<void>(resolve=>{finish=resolve;});
  await page.route("**/api/analyze",async route=>{await held;await route.continue();},{times:1});
  await page.getByRole("button",{name:"Analyze Code",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Checking source…"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Compilation Successful"})).toHaveCount(0);
  await capture(page,"states","compiler-pending");
  finish();
  await expect(page.getByRole("heading",{name:"Compilation Successful"})).toBeVisible();
  await page.route("**/api/analyze", route=>route.fulfill({status:500,json:{detail:"Fixture error"}}),{times:1});
  await page.getByRole("button",{name:"Analyze Code",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:"The backend could not complete"})).toBeVisible();
  await capture(page,"states","request-error");
  await page.route("**/api/**",route=>route.abort());
  const failedHealth=page.waitForEvent("requestfailed",{predicate:request=>new URL(request.url()).pathname==="/api/health"});
  await page.reload();
  await failedHealth;
  await expect(page.getByText("Backend offline",{exact:true})).toBeVisible({timeout:15000});
  await expect(page.locator(".source-editor .monaco-editor")).toBeVisible({timeout:15000});
  await capture(page,"states","backend-offline");
});

test("hero scheduler stops and resumes across document visibility changes",async({page})=>{
  await page.goto("/");
  const field=canvas(page);
  await expect(field).toHaveAttribute("data-running","true");
  await page.evaluate(()=>{
    Object.defineProperty(document,"hidden",{value:true,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(field).toHaveAttribute("data-running","false");
  const paused=await field.getAttribute("data-frame");
  await page.waitForTimeout(120);
  await expect(field).toHaveAttribute("data-frame",paused!);
  await page.evaluate(()=>{
    Object.defineProperty(document,"hidden",{value:false,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(field).toHaveAttribute("data-running","true");
  await expect(field).not.toHaveAttribute("data-frame",paused!);
});

test("visible lesson code and filtered cards remain usable during exit motion",async({page})=>{
  await page.goto("/learn");
  const library=page.getByRole("region",{name:"Example library"});
  const cards=library.locator("[data-lesson]");
  await expect(cards.first().locator(".lesson-preview .syntax-keyword").first()).toBeVisible();
  await expect(cards.first().locator(".lesson-preview .line-number").first()).toHaveText("1");
  await expect(page.locator(".monaco-editor")).toHaveCount(0);
  const cardList=library.locator(".lesson-cards");
  await cardList.evaluate(list=>{
    const observer=new MutationObserver(()=>{
      const leaving=list.querySelector<HTMLElement>(".lesson-exit");
      if(!leaving) return;
      observer.disconnect();
      list.setAttribute("data-exit-checked", String(leaving.inert && leaving.getAttribute("aria-hidden")==="true" &&
        leaving.getAnimations().some(animation=>animation.playState==="running")));
    });
    observer.observe(list,{childList:true});
  });
  await page.getByRole("searchbox",{name:"Search examples"}).fill("semicolon");
  await expect(cards).toHaveCount(1);
  await expect(cardList).toHaveAttribute("data-exit-checked","true");
  await expect(library.locator(".lesson-exit")).toHaveCount(0);
  await expect(library.getByRole("heading",{name:"Examples Library (1)"})).toBeVisible();
  await expect(library.getByRole("button",{name:"Try Example: Missing semicolon"})).toBeVisible();
});

test("token insight reports actual API classes and a visible active indicator",async({page})=>{
  await page.goto("/compiler");
  await page.getByRole("button",{name:"Analyze Code",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Compilation Successful"})).toBeVisible();
  const tab=page.getByRole("tab",{name:"Tokens",exact:true});
  await tab.click();
  const table=page.getByRole("table",{name:"Compiler token stream"});
  const insight=page.getByRole("complementary",{name:"Token Insight"});
  await expect(table.locator('[data-class="Literal"]').first()).toBeVisible();
  await expect(insight.locator("li")).toContainText("int main()");
  const expectedRows=await table.locator("tbody tr").count();
  const counted=await insight.locator("dd").allTextContents();
  expect(counted.reduce((sum,entry)=>sum+Number(entry),0)).toBe(expectedRows);
  await expect(tab).toHaveAttribute("aria-selected","true");
  await expect.poll(()=>tab.evaluate(node=>getComputedStyle(node,"::after").transform)).toBe("matrix(1, 0, 0, 1, 0, 0)");
});
