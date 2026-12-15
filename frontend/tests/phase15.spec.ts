import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function chooseCommand(page:Page, title:string) {
  await expect(page.getByRole("button",{name:"Open command palette",exact:true})).toBeVisible();
  await page.keyboard.press("Control+k");
  const search=page.getByRole("combobox",{name:"Find a command"});
  await expect(search).toBeFocused();
  await search.fill(title);
  await expect(page.getByRole("option",{name:title,exact:true})).toBeVisible();
  await search.press("Enter");
  await expect(search).toHaveCount(0);
}

test("runs contextual editor commands by keyboard without changing or approving source",async({page})=>{
  await page.goto("/compiler");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+k");
  const search=page.getByRole("combobox",{name:"Find a command"});
  await search.fill("Open execution visualization");
  await expect(page.getByText("No matching commands.",{exact:true})).toBeVisible();
  await search.press("Escape");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int f(){return 7@;}");
  await chooseCommand(page,"Analyze current source");
  await expect(page.locator(".source-editor .squiggly-error").first()).toBeVisible();
  await chooseCommand(page,"Toggle editor minimap");
  await expect(page.locator(".source-editor .minimap")).toBeVisible();
  const chooser=page.waitForEvent("filechooser");
  await chooseCommand(page,"Import source");
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.accept()),
    (await chooser).setFiles({name:"sample.mc",mimeType:"text/plain",buffer:Buffer.from("int f(){return 7;}")}),
  ]);
  await expect(page.locator(".source-editor .squiggly-error")).toHaveCount(0);
  const download=page.waitForEvent("download");
  await chooseCommand(page,"Export source");
  expect(await readFile((await (await download).path())!,"utf-8")).toBe("int f(){return 7;}");
  await chooseCommand(page,"Change theme");
  await page.getByRole("combobox",{name:"Appearance"}).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await page.keyboard.press("Escape");

  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  if (process.env.INTENTFORGE_VM_SOCKET) {
    await page.getByText("Advanced Settings",{exact:true}).click();
    await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  }
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByRole("heading",{name:"Suggested Fixes"}).waitFor();
  await chooseCommand(page,"Open intention evidence graph");
  await expect(page.getByRole("group",{name:"Intention evidence graph"})).toBeVisible();
  await chooseCommand(page,"Open repair history");
  await expect(page.getByRole("region",{name:"Repair timeline"})).toBeVisible();
  await expect(page.locator(".source-editor .view-lines")).toContainText("return a - b;");

  await chooseCommand(page,"Open Research Lab");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  const focus=page.getByRole("button",{name:"Focus control-flow graph",exact:true});
  await expect(focus).toBeVisible();
  await chooseCommand(page,"Focus control-flow graph");
  const exit=page.getByRole("button",{name:"Exit focus mode",exact:true});
  await expect(exit).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(search).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(focus).toBeFocused();
  await page.getByRole("button",{name:"Dataflow",exact:true}).click();
  await chooseCommand(page,"Open execution visualization");
  await expect(page.getByRole("button",{name:"Control-flow graph",exact:true})).toHaveAttribute("aria-pressed","true");
  if (process.env.INTENTFORGE_VM_SOCKET) {
    await expect(page.getByRole("region",{name:"Execution trace playback"})).toBeVisible();
  } else {
    await expect(page.getByText(/No recorded trace/)).toBeVisible();
  }
  await expect(page.locator(".source-editor .view-lines")).toContainText("return a - b;");
});

test("searches, rearranges, collapses and exports an actual control-flow graph", async ({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int total(int n){int sum=0; for(int i=0;i<n;i++){if(i==2)continue; sum+=i;}return sum;}");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  const graph=page.getByRole("group",{name:"Control-flow graph",exact:true});
  const loop=graph.locator('[data-kind="loop_header"]');
  await expect(loop).toBeVisible();
  const initial=await loop.getAttribute("transform");
  await page.getByLabel("Find node").fill("loop condition");
  await page.getByRole("button",{name:"Next match"}).click();
  await expect(loop).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("img",{name:"Graph minimap"})).toBeVisible();
  await page.getByRole("combobox",{name:"Layout",exact:true}).selectOption("horizontal");
  await expect(loop).not.toHaveAttribute("transform",initial!);
  await page.getByRole("button",{name:"Zoom in",exact:true}).click();
  const fit=page.getByRole("button",{name:"Fit graph",exact:true});
  const transform=graph.locator("[data-graph-transform]");
  const moving=await fit.evaluate(element=>{
    (element as HTMLButtonElement).click();
    const group=document.querySelector("[data-graph-transform]");
    return group?.getAnimations().some(animation=>animation.playState==="running");
  });
  expect(moving).toBe(true);
  await page.getByRole("button",{name:"Zoom in",exact:true}).click();
  await expect(graph).toHaveAttribute("data-zoom","1.25");
  expect(await transform.evaluate(element=>element.getAnimations().length)).toBe(0);
  const stopped=await fit.evaluate(element=>{
    (element as HTMLButtonElement).click();
    const group=document.querySelector("[data-graph-transform]");
    const animated=group?.getAnimations().some(animation=>animation.playState==="running");
    Object.defineProperty(document,"hidden",{value:true,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
    const cancelled=group?.getAnimations().length===0;
    Reflect.deleteProperty(document,"hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    return animated && cancelled;
  });
  expect(stopped).toBe(true);
  await page.getByRole("combobox",{name:"Node type",exact:true}).selectOption("loop_header");
  await expect(graph.locator('[data-filtered="true"]').first()).toBeVisible();
  await page.getByRole("combobox",{name:"Loop region",exact:true}).selectOption(await loop.getAttribute("data-block") ?? "");
  await expect(graph.locator('[data-kind="group"]')).toBeVisible();
  expect(await graph.locator('[data-edge]').count()).toBeGreaterThan(0);
  await page.getByRole("combobox",{name:"Loop region",exact:true}).selectOption("");
  const svgPromise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export SVG",exact:true}).click();
  expect((await svgPromise).suggestedFilename()).toBe("intentforge-control-flow.svg");
  const pngPromise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export PNG",exact:true}).click();
  expect((await pngPromise).suggestedFilename()).toBe("intentforge-control-flow.png");
  await page.getByRole("button",{name:"Dataflow",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Definition-to-use relationships"})).toBeVisible();
  const binding=page.getByRole("combobox",{name:"Lexical binding",exact:true});
  await binding.selectOption(await binding.getByRole("option",{name:/sum/}).getAttribute("value") ?? "");
  await expect(page.getByRole("rowheader",{name:"sum",exact:true}).first()).toBeVisible();
});

test("keeps a dense control-flow graph connected across layouts and exports the selected topology",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  const branches=Array.from({length:7},(_,index)=>`  if(n>${index}) total+=n; else total-=n;`);
  await page.keyboard.insertText([
    "int dense(int n){", "  int total=0;", ...branches,
    "  for(int i=0;i<n;i++){ if(i==3)continue; total+=i; }",
    "  while(n>0){ if(n==2)break; total+=n; n--; }",
    "  return total;", "}", "int helper(int n){return n;}",
  ].join("\n"));
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByLabel("Graph function").selectOption("dense");
  const graph=page.getByRole("group",{name:"Control-flow graph",exact:true});
  const blocks=graph.locator("[data-block]");
  const edges=graph.locator("[data-edge]");
  const topology=()=>edges.evaluateAll(rows=>rows.map(row=>[
    row.getAttribute("data-from"),row.getAttribute("data-to"),row.getAttribute("data-edge"),
  ]));
  await expect(blocks.first()).toBeVisible();
  const identities=await blocks.evaluateAll(rows=>rows.map(row=>row.getAttribute("data-block")));
  expect(identities.length).toBeGreaterThanOrEqual(35);
  const links=await topology();
  expect(links.filter(row=>row[2]==="back").length).toBeGreaterThanOrEqual(2);

  await page.getByLabel("Find node").fill("n==2");
  await page.getByRole("button",{name:"Next match"}).click();
  const selected=graph.locator('[data-selected="true"]');
  const identity=await selected.getAttribute("data-block");
  expect(identity).toBeTruthy();
  const detail=page.getByRole("complementary",{name:"Selected block"});
  const successors=detail.getByText("Successors",{exact:true}).locator("+ dd");
  const next=await successors.getByRole("button").first().innerText();
  await successors.getByRole("button",{name:next,exact:true}).click();
  await expect(selected).toHaveAttribute("data-block",next.slice(1));
  const predecessors=detail.getByText("Predecessors",{exact:true}).locator("+ dd");
  await predecessors.getByRole("button",{name:`B${identity}`,exact:true}).click();
  await expect(selected).toHaveAttribute("data-block",identity!);

  await page.getByRole("combobox",{name:"Layout",exact:true}).selectOption("horizontal");
  await expect(selected).toHaveAttribute("data-block",identity!);
  expect(await blocks.evaluateAll(rows=>rows.map(row=>row.getAttribute("data-block")))).toEqual(identities);
  expect(await topology()).toEqual(links);
  const ports=await graph.locator(`[data-from="${identity}"]:is([data-edge=true],[data-edge=false]) path`).evaluateAll(paths=>
    paths.map(path=>path.getAttribute("d")?.split(/[LQ]/)[0]));
  expect(new Set(ports).size).toBe(2);
  const clippedLabels=await graph.locator("[data-edge] > text").evaluateAll(labels=>labels.filter(label=>{
    const box=(label as SVGGraphicsElement).getBBox();
    const view=(label.closest("svg") as SVGSVGElement).viewBox.baseVal;
    return box.y<view.y || box.y+box.height>view.height || box.x<view.x || box.x+box.width>view.width;
  }).length);
  expect(clippedLabels).toBe(0);
  const map=page.getByRole("img",{name:"Graph minimap"});
  await map.click({position:{x:12,y:10}});
  await expect(graph).not.toHaveAttribute("data-pan-x","0");
  const loops=page.getByLabel("Loop region");
  await loops.selectOption({index:1});
  await expect(graph.locator('[data-kind="group"]')).toBeVisible();
  expect((await topology()).length).toBeLessThan(links.length);
  await loops.selectOption("");
  expect(await topology()).toEqual(links);

  const svgResult=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export SVG",exact:true}).click();
  const svg=await readFile((await (await svgResult).path())!,"utf-8");
  expect((svg.match(/data-block=/g) ?? []).length).toBe(identities.length);
  expect((svg.match(/data-edge=/g) ?? []).length).toBe(links.length);
  await page.getByRole("combobox",{name:"Export scope",exact:true}).selectOption("viewport");
  const pngResult=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export PNG",exact:true}).click();
  const png=await readFile((await (await pngResult).path())!);
  expect(png.subarray(0,8)).toEqual(Buffer.from([137,80,78,71,13,10,26,10]));
  await page.getByLabel("Graph function").selectOption("helper");
  expect(await blocks.count()).toBeLessThan(identities.length);
});

test("rewinds genuine playback and synchronizes exact blocks without further executions", async ({page})=>{
  test.skip(!process.env.INTENTFORGE_VM_SOCKET,"Requires the private loopback worker");
  let runs=0;
  page.on("request",request=>{
    if (request.method()==="POST" && request.url().endsWith("/v1/behavioral-verification")) runs+=1;
  });
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  const finished=page.waitForResponse(response=>response.request().method()==="POST" && response.url().endsWith("/v1/behavioral-verification"));
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  const payload=await (await finished).json();
  expect(payload.availability.status).toBe("available");
  const result=payload.original;
  expect(result.execution.playback.events.length).toBeGreaterThan(4);
  await page.getByRole("link",{name:"Research Lab",exact:true}).click();
  const playback=page.getByRole("region",{name:"Execution trace playback"});
  await expect(playback.getByRole("heading",{name:/Execution trace/})).toBeVisible();
  await playback.getByRole("button",{name:"Next step"}).click();
  await expect(page.locator('[data-trace="true"][data-block]')).toHaveCount(1);
  await playback.getByRole("button",{name:"Last event"}).click();
  await playback.getByRole("button",{name:"First event"}).click();
  await expect(playback.getByRole("button",{name:"Previous step"})).toBeDisabled();
  expect(runs).toBe(1);
});

test("shows the same scoped intention evidence in graph and list views", async ({page})=>{
  let releaseEditor=()=>{};
  const editorDelay=new Promise<void>(resolve=>{releaseEditor=resolve;});
  await page.route(/\/CodeEditor(?:\.tsx(?:\?|$)|-[^/]+\.js$)/,async route=>{
    await editorDelay;
    await route.continue();
  });
  try {
    await page.goto("/learn");
    await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
    await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
    await page.getByText("Intention evidence",{exact:true}).click();
    const graph=page.getByRole("group",{name:"Intention evidence graph"});
    await expect(graph).toBeVisible();
    await expect(graph.locator("[data-relationship=supports]").first()).toBeAttached();
    const requirement=graph.getByRole("button",{name:/^Requirement · .*supplied examples/});
    await expect(requirement).toHaveAttribute("data-tone","requirement");
    await expect(requirement.locator("text.evidence-caption")).toHaveText("Requirement");
    await expect(requirement.locator("path.evidence-symbol")).toBeVisible();
    await requirement.press("Enter");
    await expect(requirement).toHaveAttribute("aria-pressed","true");
    const panel=page.getByRole("region",{name:"Selected intention evidence"});
    await panel.getByRole("button",{name:/^requires ·/}).first().click();
    await expect(graph.locator('[data-kind="hypothesis"][aria-pressed="true"]')).toBeVisible();
    const candidate=graph.locator('[data-kind="candidate"]').first();
    await candidate.click();
    if (process.env.INTENTFORGE_VM_SOCKET) {
      await expect(graph.getByRole("button",{name:"Failed check · MISMATCHES SUPPLIED TESTS",exact:true})).toHaveAttribute("data-tone","failure");
      await expect(graph.getByRole("button",{name:"Passed check · MATCHES SUPPLIED TESTS",exact:true})).toHaveAttribute("data-tone","support");
    } else {
      await expect(panel.getByText("Behavior remains unverified for this candidate.",{exact:true})).toBeVisible();
      await expect(graph.getByRole("button",{name:/SUPPLIED TESTS/})).toHaveCount(0);
    }
    const candidateFilter=page.getByRole("combobox",{name:"Evidence candidate"});
    await candidateFilter.selectOption({index:1});
    await page.getByRole("button",{name:"List view",exact:true}).click();
    await expect(page.locator(".evidence-list button[aria-pressed=true]")).toContainText("candidate");
    await panel.getByRole("button",{name:/^changes · Proposed edit location/}).click();
    await expect(panel.getByLabel("Source excerpt")).toContainText("a - b");
    await panel.getByRole("button",{name:/^Source line/}).click();
    const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
    await expect(editor).toHaveCount(0);
    releaseEditor();
    await expect(editor).toBeFocused({timeout:15000});
    await page.getByRole("button",{name:/validation · Candidate passed compiler validation/}).first().click();
    await expect(panel).toContainText("mini-c-compiler");
  } finally {
    releaseEditor();
  }
});

const semanticEvidenceCases=[
  {name:"loop-boundary repair",source:"int f(int a,int n,int stride){int tally=0;for(int i=a;n>=i;i+=stride){tally++;}return tally;}",
    vectors:[[[0,4,2],2],[[2,9,3],3],[[3,3,2],0],[[8,5,0],0]],candidate:"WINDOW BOUNDARY CONSTRAINT"},
  {name:"branch-related repair",source:"int f(int x){if(x<0){return 4*x+1;}return 8*x-2;}",
    vectors:[[[-4],-11],[[-3],-8],[[2],12],[[3],19]],candidate:"CROSS BRANCH COEFFICIENTS"},
] as const;

for (const {name,source,vectors,candidate} of semanticEvidenceCases) {
  test(`renders genuine ${name} evidence with scoped uncertainty`,async({page})=>{
    await page.goto("/intention");
    const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
    await editor.focus();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(source);
    await page.getByLabel("Use for analysis").selectOption("examples");
    await page.getByLabel("Function",{exact:true}).fill("f");
    await page.getByText("Advanced Settings",{exact:true}).click();
    await page.getByLabel("Test cases (JSON)").fill(JSON.stringify(vectors.map(([args,expected_return])=>({args,expected_return}))));
    await page.getByRole("button",{name:"Import JSON",exact:true}).click();
    await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
    await page.getByText("Intention evidence",{exact:true}).click();
    const graph=page.getByRole("group",{name:"Intention evidence graph"});
    await expect(graph.getByRole("button",{name:`Candidate · ${candidate}`,exact:true})).toBeVisible();
    await expect(graph.getByRole("button",{name:/^Evidence limit ·/})).toHaveAttribute("data-tone","uncertain");
    await expect(graph.getByRole("button",{name:"Passed check · Candidate passed compiler validation",exact:true})).toBeVisible();
  });
}

test("distinguishes code-only abstention from a correct program observed on the private worker",async({page})=>{
  await page.goto("/intention");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int f(int a,int b){return a+b;}");
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByText("Intention evidence",{exact:true}).click();
  const graph=page.getByRole("group",{name:"Intention evidence graph"});
  await expect(graph.getByRole("button",{name:/^Abstention ·/})).toBeVisible();
  await expect(graph.getByRole("button",{name:/^Assumption · No expected behavior supplied/})).toBeVisible();
  await expect(graph.locator('[data-kind="candidate"]')).toHaveCount(0);
  await page.getByLabel("Use for analysis").selectOption("examples");
  await page.getByLabel("Function",{exact:true}).fill("f");
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByLabel("Test cases (JSON)").fill('[{"args":[5,3],"expected_return":8},{"args":[10,2],"expected_return":12}]');
  await page.getByRole("button",{name:"Import JSON",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  const summary=page.getByText("Intention evidence",{exact:true});
  await expect(summary).toBeVisible();
  if (!(await graph.isVisible())) await summary.click();
  await expect(graph.getByRole("button",{name:/^Requirement · .*supplied examples/})).toBeVisible();
  await expect(graph.locator('[data-kind="candidate"]')).toHaveCount(0);
  await expect(graph.getByRole("button",{name:/No expected behavior supplied/})).toHaveCount(0);
  const observation=graph.getByRole("button",{name:"Passed check · MATCHES SUPPLIED TESTS",exact:true});
  if (process.env.INTENTFORGE_VM_SOCKET) {
    await observation.click();
    await expect(page.getByRole("region",{name:"Selected intention evidence"})).toContainText("restricted Mini-C worker");
  } else {
    await expect(observation).toHaveCount(0);
  }
});

test("identifies conflicting expected outputs before requesting analysis",async({page})=>{
  let analyses=0;
  page.on("request",request=>{
    if (request.method()==="POST" && request.url().endsWith("/v1/intention-analysis") &&
        request.postDataJSON()?.mode==="examples") analyses++;
  });
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  const cases=page.getByRole("region",{name:"Intent and repair result"});
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByLabel("Test cases (JSON)").fill('[{"args":[5,3],"expected_return":8},{"args":[5,3],"expected_return":2}]');
  await page.getByRole("button",{name:"Import JSON",exact:true}).click();
  const conflict="Test case 2: The same input has a different expected output in case 1.";
  await expect(cases.getByRole("alert")).toHaveText(conflict);
  await expect(page.getByLabel("Case 2 expected output",{exact:true})).toHaveValue("12");

  const input=page.getByLabel("Case 2 a",{exact:true});
  const other=page.getByLabel("Case 2 b",{exact:true});
  await input.fill("5");
  await other.fill("3");
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await expect(cases.getByRole("alert")).toHaveText(conflict);
  await expect(cases.getByText("Intention evidence",{exact:true})).toHaveCount(0);
  expect(analyses).toBe(0);
});

test("stores drafts only with consent and restores without an analysis or approval", async ({page})=>{
  await page.goto("/compiler");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int localDraft(){return 3;}");
  expect(await page.evaluate(()=>localStorage.getItem("intentforge.source-draft.v1"))).toBeNull();
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await page.getByRole("checkbox",{name:"Save source and authored expectations on this browser"}).check();
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem("intentforge.source-draft.v1"))).toContain("localDraft");
  await page.reload();
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await page.getByRole("button",{name:"Restore saved source draft",exact:true}).click();
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await expect(page.locator(".source-editor .view-lines")).toContainText("localDraft");
  await expect(page.getByRole("status").filter({hasText:"Draft restored"})).toBeVisible();
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await page.getByRole("button",{name:"Clear saved draft",exact:true}).click();
  expect(await page.evaluate(()=>localStorage.getItem("intentforge.source-draft.v1"))).toBeNull();
});

test("reports draft quota and deletion failures while keeping the current source editable",async({page})=>{
  await page.addInitScript(()=>{
    const set=Storage.prototype.setItem;
    const remove=Storage.prototype.removeItem;
    Storage.prototype.setItem=function(key,value) {
      if (key==="intentforge.source-draft.v1") throw new DOMException("Quota reached","QuotaExceededError");
      return set.call(this,key,value);
    };
    Storage.prototype.removeItem=function(key) {
      if (key==="intentforge.source-draft.v1") throw new DOMException("Storage unavailable","SecurityError");
      return remove.call(this,key);
    };
  });
  await page.goto("/compiler");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int unsaved(){return 27;}");
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  const consent=page.getByRole("checkbox",{name:"Save source and authored expectations on this browser"});
  await consent.check();
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await expect(page.getByRole("status").filter({hasText:"Local recovery could not save this draft."})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem("intentforge.source-draft.v1"))).toBeNull();
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await page.getByRole("button",{name:"Clear saved draft",exact:true}).click();
  await expect(consent).toBeChecked();
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await expect(page.getByRole("status").filter({hasText:"Browser storage is unavailable."})).toBeVisible();
  await editor.focus();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" // editable");
  await expect(page.locator(".source-editor .view-lines")).toContainText("editable");
});

test("records a declined repair and restores a history snapshot as a fresh draft", async ({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByRole("button",{name:"Keep Original",exact:true}).click();
  await page.getByText(/Repair history \d+ events/).click();
  const timeline=page.getByRole("region",{name:"Repair timeline"});
  await expect(timeline.getByRole("button",{name:/Requirements/})).toBeVisible();
  await expect(timeline.getByRole("button",{name:/Original snapshot/})).toBeVisible();
  await expect(timeline.getByRole("button",{name:/Candidate generation/})).toBeVisible();
  await timeline.getByRole("button",{name:/Compiler validation/}).click();
  await timeline.getByText("Recorded analysis identity",{exact:true}).click();
  await expect(timeline.getByText("Source revision",{exact:true})).toBeVisible();
  const comparison=timeline.getByRole("combobox",{name:"Compare snapshot with"});
  const candidate=await comparison.getByRole("option",{name:/Candidate 1/}).getAttribute("value");
  await comparison.selectOption(candidate!);
  await timeline.getByRole("button",{name:"Unified",exact:true}).click();
  await expect(timeline.locator("mark").first()).toBeVisible();
  await timeline.getByRole("button",{name:/Original retained/}).click();
  await expect(timeline.getByText(/Declined candidate/)).toBeVisible();
  await timeline.getByRole("button",{name:"Restore snapshot"}).click();
  await expect(page.getByRole("status").filter({hasText:"Snapshot restored"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Review Repair",exact:true})).toHaveCount(0);
  await expect(timeline.getByRole("button",{name:/Snapshot restored/})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem("intentforge.source-draft.v1"))).toBeNull();
});

test("switches and persists appearance while retaining the edited source", async ({page})=>{
  await page.emulateMedia({colorScheme:"light",reducedMotion:"reduce"});
  await page.goto("/compiler");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();await page.keyboard.press("Control+A");await page.keyboard.insertText("int themeDraft(){return 4;}");
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  const appearance=page.getByRole("combobox",{name:"Appearance",exact:true});
  await appearance.selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await page.getByRole("button",{name:"Close",exact:true}).click();
  await expect(page.locator(".source-editor .view-lines")).toContainText("themeDraft");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await appearance.selectOption("system");
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await page.emulateMedia({colorScheme:"dark"});
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
});

async function setAppearance(page:Page, mode:"light"|"dark"|"system") {
  await page.getByRole("button",{name:"Settings",exact:true}).click();
  await page.getByRole("combobox",{name:"Appearance"}).selectOption(mode);
  await page.getByRole("button",{name:"Close",exact:true}).click();
}

test("animates the active particle palette and recolors immediately with reduced motion",async({page})=>{
  await page.emulateMedia({colorScheme:"light",reducedMotion:"no-preference"});
  await page.goto("/");
  const particles=page.locator("canvas[data-frame]");
  await expect(particles).toHaveAttribute("data-running","true");
  await particles.evaluate(canvas=>{
    const samples:number[]=[];
    const watch=new MutationObserver(()=>{
      const value=Number(canvas.dataset.paletteBlend);
      if (value<1) {
        samples.push(value);
        canvas.dataset.testBlends=JSON.stringify(samples);
      }
    });
    watch.observe(canvas,{attributes:true,attributeFilter:["data-palette-blend"]});
  });
  await page.emulateMedia({colorScheme:"dark",reducedMotion:"no-preference"});
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await expect.poll(async()=>(JSON.parse(await particles.getAttribute("data-test-blends") ?? "[]") as number[])
    .some(value=>value>0 && value<1)).toBe(true);
  await expect(particles).toHaveAttribute("data-palette-blend","1.00");
  await page.emulateMedia({reducedMotion:"reduce",colorScheme:"light"});
  await expect(particles).toHaveAttribute("data-running","false");
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await expect(particles).toHaveAttribute("data-palette-blend","1.00");
  await page.emulateMedia({reducedMotion:"reduce",colorScheme:"dark"});
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await expect(particles).toHaveAttribute("data-running","false");
});

test("preserves live Intention, graph, playback and Learning state across theme changes",async({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  if (process.env.INTENTFORGE_VM_SOCKET) {
    await page.getByText("Advanced Settings",{exact:true}).click();
    await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  }
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await expect(page.getByRole("button",{name:"Review Repair",exact:true})).toBeEnabled();
  await page.getByText("Intention evidence",{exact:true}).click();
  const evidence=page.getByRole("group",{name:"Intention evidence graph"});
  const candidate=evidence.locator('[data-kind="candidate"]').first();
  await candidate.click();
  await page.getByRole("button",{name:"Unified",exact:true}).click();
  await chooseCommand(page,"Open repair history");
  const snapshot=page.getByRole("region",{name:"Repair timeline"}).getByRole("button",{name:/Original snapshot/});
  await snapshot.click();
  await setAppearance(page,"dark");
  await expect(candidate).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("#active-repair-diff").getByRole("button",{name:"Unified",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(snapshot).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".source-editor .view-lines")).toContainText("return a - b;");

  await page.getByRole("link",{name:"Research Lab",exact:true}).click();
  const graph=page.getByRole("group",{name:"Control-flow graph",exact:true});
  await expect(graph).toBeVisible();
  await page.getByRole("button",{name:"Zoom in",exact:true}).click();
  const block=graph.locator('[data-kind="return"]').first();
  await block.click();
  await expect(block.locator("text")).toHaveCSS("stroke","none");
  const fill=await block.locator("rect").evaluate(node=>getComputedStyle(node).fill);
  if (process.env.INTENTFORGE_VM_SOCKET) {
    const playback=page.getByRole("region",{name:"Execution trace playback"});
    const slider=playback.getByLabel("Trace position");
    await slider.press("ArrowRight");
    const position=await slider.inputValue();
    await setAppearance(page,"light");
    await expect(slider).toHaveValue(position);
    await playback.getByLabel("Speed").selectOption("0.25");
    await playback.getByRole("button",{name:"Play trace",exact:true}).click();
    await setAppearance(page,"dark");
    const pause=playback.getByRole("button",{name:"Pause trace",exact:true});
    await expect(pause).toBeVisible();
    await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThan(Number(position));
    await pause.click();
    await setAppearance(page,"light");
  } else {
    await setAppearance(page,"light");
  }
  await expect(graph).toHaveAttribute("data-zoom","1.25");
  await expect(block).toHaveAttribute("aria-pressed","true");
  await expect.poll(()=>block.locator("rect").evaluate(node=>getComputedStyle(node).fill)).not.toBe(fill);
  await expect.poll(()=>block.locator("rect").evaluate(node=>getComputedStyle(node).transitionProperty)).toContain("fill");
  const artwork=page.locator(".workspace-art .wave-ink").first();
  await expect.poll(()=>artwork.evaluate(node=>getComputedStyle(node).transitionProperty)).toContain("stroke");
  await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
  const chart=page.getByRole("img",{name:"Behavioral benchmark chart",exact:true});
  const bars=chart.locator(".benchmark-bar");
  await expect(bars.first()).toBeVisible();
  const chartFill=await bars.first().evaluate(node=>getComputedStyle(node).fill);
  await setAppearance(page,"dark");
  await expect.poll(()=>bars.first().evaluate(node=>getComputedStyle(node).fill)).not.toBe(chartFill);
  await expect.poll(()=>bars.first().evaluate(node=>getComputedStyle(node).transitionProperty)).toContain("fill");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect.poll(()=>bars.first().evaluate(node=>getComputedStyle(node).transitionProperty)).toBe("none");
  await page.getByRole("link",{name:"Learn",exact:true}).click();
  await page.getByText("Interactive exercises",{exact:true}).click();
  const practice=page.getByRole("region",{name:"Interactive exercise library"});
  await practice.getByRole("button",{name:"Predict control flow",exact:true}).click();
  await practice.getByRole("radio",{name:"2",exact:true}).check();
  await setAppearance(page,"light");
  await expect(practice.getByRole("radio",{name:"2",exact:true})).toBeChecked();
  await practice.getByRole("button",{name:"Check exercise",exact:true}).click();
  await expect(practice).toContainText("1 / 8 exercises completed");
});

test("grades compiler, AST, CFG and ambiguity exercises against their evidence", async ({page})=>{
  await page.goto("/learn");
  await page.getByText("Interactive exercises",{exact:true}).click();
  const library=page.getByRole("region",{name:"Interactive exercise library"});
  const exercises=library.getByRole("navigation",{name:"Exercise chapters"});
  for (const [name,answer] of [["Explore a syntax tree","BinaryExpression"],["Predict control flow","2"],
    ["Recognize ambiguous intention","An expected output for (5, 3)"]]) {
    await exercises.getByRole("button",{name,exact:true}).click();
    await library.getByRole("radio",{name:answer,exact:true}).check();
    await library.getByRole("button",{name:"Reveal hint",exact:true}).click();
    await library.getByRole("button",{name:"Check exercise",exact:true}).click();
    await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Correct");
  }
  for (const [name,source] of [["Identify a lexical error","int f(){return 4;}"],["Repair a semantic error","bool f(){return true;}"]]) {
    await exercises.getByRole("button",{name,exact:true}).click();
    await library.getByRole("textbox",{name:"Mini-C source editor",exact:true}).focus();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(source);
    await library.getByRole("button",{name:"Check exercise",exact:true}).click();
    await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Correct");
  }
  await expect(exercises).toContainText("5 / 8 exercises completed");
});

test("links genuine exercise diagnostics to the source with reduced-motion support",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/learn");
  await page.getByText("Interactive exercises",{exact:true}).click();
  const library=page.getByRole("region",{name:"Interactive exercise library"});
  await library.getByRole("button",{name:"Identify a lexical error",exact:true}).click();
  await library.getByRole("button",{name:"Check exercise",exact:true}).click();
  await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Try again");
  const link=library.getByRole("button",{name:/Go to source line/});
  await expect(link).toHaveCSS("animation-name","none");
  await link.click();
  await expect(library.getByRole("textbox",{name:"Mini-C source editor",exact:true})).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int f(){return 4;}");
  await expect(link).toHaveCount(0);
});

test("keeps local Learning progress across failed attempts and resets only progress",async({page})=>{
  const progressKey="intentforge.learning-progress.v1";
  await page.addInitScript(key=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(["semantic","unknown"]));
  },progressKey);
  await page.goto("/learn");
  const open=()=>page.getByText("Interactive exercises",{exact:true}).click();
  await open();
  const library=page.getByRole("region",{name:"Interactive exercise library"});
  const chapters=library.getByRole("navigation",{name:"Exercise chapters"});
  const syntax=chapters.getByRole("button",{name:"Explore a syntax tree",exact:true});
  await expect(chapters).toContainText("1 / 8 exercises completed");
  await expect(syntax).toHaveAccessibleDescription("Not started");
  await syntax.click();
  await expect(syntax).toHaveAttribute("aria-current","true");
  await library.getByRole("button",{name:"Reveal hint",exact:true}).click();
  await expect(library.getByText("1 hint left",{exact:true})).toBeVisible();
  await expect(syntax).toHaveAccessibleDescription("In progress");
  await library.getByRole("radio",{name:"VariableDeclaration",exact:true}).check();
  await library.getByRole("button",{name:"Check exercise",exact:true}).click();
  await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Try again");
  await expect(syntax).toHaveAccessibleDescription("Previously attempted");
  if (process.env.INTENTFORGE_LEARNING_CAPTURE) {
    await library.screenshot({path:process.env.INTENTFORGE_LEARNING_CAPTURE,type:"jpeg",quality:78});
  }
  await page.reload();
  await open();
  await expect(syntax).toHaveAccessibleDescription("Previously attempted");
  await syntax.click();
  await library.getByRole("radio",{name:"BinaryExpression",exact:true}).check();
  await library.getByRole("button",{name:"Check exercise",exact:true}).click();
  await expect(chapters).toContainText("2 / 8 exercises completed");
  const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),progressKey);
  expect(stored).toEqual({semantic:"completed","syntax-tree":"completed"});
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.dismiss()),
    chapters.getByRole("button",{name:"Reset learning progress",exact:true}).click(),
  ]);
  await expect(chapters).toContainText("2 / 8 exercises completed");
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.accept()),
    chapters.getByRole("button",{name:"Reset learning progress",exact:true}).click(),
  ]);
  await expect(chapters).toContainText("0 / 8 exercises completed");
  await expect(syntax).toHaveAccessibleDescription("Not started");
  await expect(library.getByRole("radio",{name:"BinaryExpression",exact:true})).toBeChecked();
  await expect.poll(()=>page.evaluate(key=>localStorage.getItem(key),progressKey)).toBe("{}");
});

test("filters and inspects the Learning library and transfers an exercise in Dark mode",async({page})=>{
  await page.goto("/learn");
  await chooseCommand(page,"Change theme");
  await page.getByRole("combobox",{name:"Appearance"}).selectOption("dark");
  await page.keyboard.press("Escape");
  const library=page.getByRole("region",{name:"Example library"});
  await page.getByRole("combobox",{name:"Topic",exact:true}).selectOption("Arrays & loops");
  await page.getByRole("combobox",{name:"Difficulty",exact:true}).selectOption("Advanced");
  await expect(library.locator("[data-lesson]")).toHaveCount(1);
  const authored=library.locator("[data-lesson]").first();
  await authored.getByText("Preview source",{exact:true}).click();
  await expect(authored.getByRole("table",{name:"Supplied examples"})).toContainText("-8");
  await expect(authored.locator("details pre")).toContainText("return sum;");
  await page.getByRole("searchbox",{name:"Search examples"}).fill("missing item");
  await expect(library.getByRole("status")).toHaveText("No examples match these filters.");
  await library.getByRole("button",{name:"Clear filters",exact:true}).click();
  await page.getByRole("combobox",{name:"Sort by",exact:true}).selectOption("title");
  await expect(library.locator("[data-lesson]").first()).toHaveAttribute("data-lesson","A correct program");
  await expect(page.getByRole("heading",{name:"Guided Learning",exact:true})).toBeVisible();
  await page.getByText("Interactive exercises",{exact:true}).click();
  const exercise=page.getByRole("region",{name:"Interactive exercise library"});
  await exercise.getByRole("button",{name:"Correct a loop boundary",exact:true}).click();
  await expect(exercise.getByText("Challenge · Program analysis",{exact:true})).toBeVisible();
  await exercise.getByRole("button",{name:"Predict control flow",exact:true}).click();
  await expect(exercise.getByText("Exercise · Program analysis",{exact:true})).toBeVisible();
  await exercise.getByRole("button",{name:"Open in workspace",exact:true}).click();
  await expect(page).toHaveURL(/\/research$/);
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await expect(page.locator(".source-editor .view-lines")).toContainText("if(x>0)return x;");
});

test("keeps real behavioral Learning checks unavailable in analysis-only mode",async({page})=>{
  test.skip(Boolean(process.env.INTENTFORGE_VM_SOCKET),"Exercise the analysis-only gateway separately");
  let executions=0;
  page.on("request",request=>{
    if (request.method()==="POST" && request.url().endsWith("/v1/behavioral-verification")) executions++;
  });
  await page.goto("/learn");
  await page.getByText("Interactive exercises",{exact:true}).click();
  const library=page.getByRole("region",{name:"Interactive exercise library"});
  await library.getByRole("button",{name:"Compare expected and observed results",exact:true}).click();
  await library.getByRole("radio",{name:"2",exact:true}).check();
  await library.getByRole("button",{name:"Check exercise",exact:true}).click();
  await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Check unavailable");
  await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Analysis-only mode");
  await library.getByText("Authored explanation",{exact:true}).click();
  await expect(library.getByText(/Subtraction produces 2/)).toBeVisible();
  await expect(library).toContainText("0 / 8 exercises completed");
  expect(executions).toBe(0);
});

test("filters frozen benchmark cases and exports current research data", async ({page})=>{
  await page.goto("/research");
  await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
  const dashboard=page.getByRole("region",{name:"Benchmark dashboard"});
  await dashboard.getByRole("combobox",{name:"Benchmark dataset"}).selectOption("diagnostic");
  await dashboard.getByRole("combobox",{name:"Defect family"}).selectOption("recursive-argument-order");
  await dashboard.getByRole("combobox",{name:"Benchmark profile"}).selectOption("shipped-13");
  await expect(dashboard.getByRole("table",{name:"Benchmark metrics"})).toContainText("0/1");
  const failure=dashboard.getByRole("combobox",{name:"Inspect failed case"});
  await failure.selectOption("shipped-13/gcd-argument-order");
  await expect(dashboard.getByRole("heading",{name:"gcd-argument-order"})).toBeVisible();
  const download=page.waitForEvent("download");
  await dashboard.getByRole("button",{name:"Export JSON",exact:true}).click();
  expect((await download).suggestedFilename()).toBe("intentforge-benchmark.json");
});

test("loads the authored cohort on demand without showing results from an interrupted selection",async({page})=>{
  let releaseReport=()=>{};
  const reportReady=new Promise<void>(resolve=>{releaseReport=resolve;});
  let requests=0;
  await page.route(/phase15-contractual-development-v3(?:\.json(?:\?|$)|-[^/]+\.js$)/,async route=>{
    requests++;
    await reportReady;
    await route.continue();
  });
  try {
    await page.goto("/research");
    await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
    const dashboard=page.getByRole("region",{name:"Benchmark dashboard"});
    const dataset=dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true});
    const summary=dashboard.getByRole("table",{name:"Benchmark metrics"});
    await expect(summary).toBeVisible();
    expect(requests).toBe(0);
    await dataset.selectOption("contractualDevelopment");
    await expect(dashboard.getByRole("status")).toHaveText("Loading frozen benchmark report…");
    await expect(summary).toHaveCount(0);
    await expect.poll(()=>requests).toBe(1);
    await dataset.selectOption("tickDifference");
    await expect(summary).toContainText("contractual v3");
    releaseReport();
    await dataset.selectOption("contractualDevelopment");
    await dashboard.getByLabel("Benchmark cohort").selectOption("selection · mutations");
    await expect(summary.getByRole("row",{name:/contractual v3/})).toContainText("6/7");
    expect(requests).toBe(1);
  } finally {
    releaseReport();
  }
});

test("charts compatible benchmark denominators and exposes the frozen MicroPython and ablation results",async({page})=>{
  await page.goto("/research");
  await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
  const dashboard=page.getByRole("region",{name:"Benchmark dashboard"});
  const dataset=dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true});
  const chart=dashboard.getByRole("img",{name:"Behavioral benchmark chart"});
  await dashboard.getByText("Ablation comparison",{exact:true}).click();
  const historical=dashboard.getByRole("table",{name:"Phase 12 ablations"});
  await expect(historical.getByRole("row",{name:/State only/})).toContainText("logical, initialization, coordinate");
  await expect(historical.getByRole("row",{name:/Combined/})).toContainText("None");
  await dataset.selectOption("contractualDevelopment");
  await dashboard.getByLabel("Benchmark cohort").selectOption("selection · mutations");
  await expect(dashboard.locator("details").filter({hasText:"Ablation comparison"})).toHaveJSProperty("open",true);
  const ablations=dashboard.getByRole("table",{name:"Contractual v3 ablations"});
  await expect(ablations.getByRole("row",{name:/Deterministic full search/})).toContainText("6/7");
  await expect(ablations.getByRole("row",{name:/Logistic order without semantic context/})).toContainText("4/7");
  await dashboard.getByLabel("Benchmark profile").selectOption("contractual-v3");
  await dashboard.getByLabel("Chart grouping").selectOption("family");
  const families=dashboard.getByRole("table",{name:"Defect family metrics"});
  await expect(families.getByRole("row").first()).toContainText("Candidate recall");
  await expect(families.getByRole("row").nth(1)).toContainText(/1\/1|0\/1|Unavailable/);
  await dataset.selectOption("tickDifference");
  await dashboard.getByLabel("Chart metric").selectOption("precisionRecall");
  await expect(chart.locator("text").filter({hasText:"Top-ranked precision"})).toHaveCount(3);
  await expect(chart.locator("text").filter({hasText:"Unavailable"})).toHaveCount(3);
  await expect(chart.locator("text").filter({hasText:"0/1"})).toHaveCount(3);
  if (process.env.INTENTFORGE_BENCHMARK_CAPTURE) {
    await chart.screenshot({path:process.env.INTENTFORGE_BENCHMARK_CAPTURE,type:"jpeg",quality:80});
  }
  await dashboard.getByLabel("Chart metric").selectOption("alerts");
  await expect(chart.locator("text").filter({hasText:"0/1"})).toHaveCount(3);
  await dashboard.getByLabel("Chart metric").selectOption("abstention");
  await expect(chart.locator("text").filter({hasText:"2/2"})).toHaveCount(3);
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/micropython-tick-difference/documented-defects");
  await expect(dashboard.getByText(/found no compatible edit/)).toBeVisible();
  const exported=page.waitForEvent("download");
  await dashboard.getByRole("button",{name:"Export JSON",exact:true}).click();
  const payload=JSON.parse(await readFile((await (await exported).path())!,"utf-8"));
  expect(payload.dataset).toBe("tickDifference");
  expect(payload.chart.metric).toBe("abstention");
  expect(payload.chart.rows.map(({cases,abstain}:{cases:number;abstain:number})=>[cases,abstain])).toEqual([[2,2],[2,2],[2,2]]);
  const csvDownload=page.waitForEvent("download");
  await dashboard.getByRole("button",{name:"Export CSV",exact:true}).click();
  const csv=await readFile((await (await csvDownload).path())!,"utf-8");
  expect(csv).toContain("contractual-v3,2,1,0,0,0,0,1,0,2");
  const svgDownload=page.waitForEvent("download");
  await dashboard.getByRole("button",{name:"Export SVG",exact:true}).click();
  const svg=await readFile((await (await svgDownload).path())!,"utf-8");
  expect(svg).toContain("Cases without a suggestion");
  expect(svg).toContain("2/2");
  await page.emulateMedia({media:"print"});
  await expect(dashboard.locator(".benchmark-print-context")).toContainText("phase15-documented-tick-difference-v3.json");
  await expect(dashboard.getByRole("table",{name:"Benchmark metrics"})).toBeVisible();
  await expect(dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true})).not.toBeVisible();
});

test("animates frozen chart geometry while current denominators update immediately",async({page})=>{
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/research");
  await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
  const dashboard=page.getByRole("region",{name:"Benchmark dashboard"});
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("tickDifference");
  const metric=dashboard.getByLabel("Chart metric");
  const chart=dashboard.getByRole("img",{name:"Behavioral benchmark chart"});
  const bar=chart.locator(".benchmark-bar").first();
  const barWidth=()=>bar.evaluate(node=>(node as SVGRectElement).getBBox().width);
  await metric.selectOption("alerts");
  await expect.poll(barWidth).toBe(0);
  await metric.selectOption("abstention");
  await expect(chart.locator("text").filter({hasText:"2/2"})).toHaveCount(3);
  const intermediate=await bar.evaluate(async node=>{
    for (let frame=0;frame<10;frame++) {
      const width=(node as SVGRectElement).getBBox().width;
      if (width>0 && width<252) return width;
      await new Promise(requestAnimationFrame);
    }
    return 0;
  });
  expect(intermediate).toBeGreaterThan(0);
  await metric.selectOption("alerts");
  await expect(chart.locator("text").filter({hasText:"0/1"})).toHaveCount(3);
  await expect.poll(barWidth).toBe(0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await metric.selectOption("abstention");
  await expect(chart.locator("text").filter({hasText:"2/2"})).toHaveCount(3);
  expect(await barWidth()).toBe(252);
});

test("inspects a scoped binding in Monaco and drops evidence after editing",async({page})=>{
  await page.goto("/compiler");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int f(int n) {\n  int score=1;\n  if(n>0){int score=2; return score;}\n  return score;\n}");
  await page.getByRole("button",{name:"Analyze Code",exact:true}).click();
  await expect(page.getByText("1 scoped reference · first use",{exact:true}).first()).toBeVisible();
  await page.getByText("Editor tools",{exact:true}).click();
  await page.getByRole("button",{name:"Minimap",exact:true}).click();
  await expect(page.locator(".source-editor .minimap")).toBeVisible();
  await editor.focus();await page.keyboard.press("Control+Home");await page.keyboard.insertText("//edited\n");
  await expect(page.getByText("1 scoped reference · first use",{exact:true})).toHaveCount(0);
});

test("links Monaco hover and definitions to exact compiler-bound names",async({page})=>{
  await page.goto("/compiler");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText([
    "int inc(int n){return n+1;}", "int f(int n){", " int x=0;", " if(n>0){int x=2;",
    "  n+=inc(x); n+=x;", " }", " return x+5;", "}",
  ].join("\n"));
  await page.getByRole("button",{name:"Analyze Code",exact:true}).click();
  await expect(page.getByText("2 scoped references · first use",{exact:true}).first()).toBeVisible();
  const code=page.locator(".source-editor .view-line");
  const hover=page.locator(".monaco-hover:not(.hidden)");
  const activeLine=page.locator(".source-editor .line-numbers.active-line-number");
  async function command(label:string) {
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox",{name:"Find a command"}).fill(label);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog",{name:"Search commands"})).toHaveCount(0);
  }
  async function position(line:string, token:string) {
    const sourceLine=code.filter({hasText:line});
    await page.mouse.move(2,2);
    await sourceLine.scrollIntoViewIfNeeded();
    return sourceLine.evaluate((row,text)=>{
      const walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
      let node=walker.nextNode();
      while (node) {
        const start=node.textContent?.indexOf(text) ?? -1;
        if (start>=0) {
          const range=document.createRange();
          range.setStart(node,start);
          range.setEnd(node,start+text.length);
          const rect=range.getBoundingClientRect();
          return {x:rect.left+Math.min(rect.width/3,5),y:rect.top+rect.height/2};
        }
        node=walker.nextNode();
      }
      throw new Error(`Could not find ${text} in the rendered source line`);
    },token);
  }
  async function inspect(line:string, token:string, declaration:number) {
    const point=await position(line,token);
    await page.mouse.move(point.x,point.y);
    await expect(hover).toContainText(`declared at line ${declaration}`);
    return point;
  }
  await inspect("n+=inc(x);","x",4);
  await expect(hover).toContainText("2 scoped references");
  await expect(hover.locator("p").first()).toHaveCSS("color","rgb(230, 237, 249)");
  if (process.env.INTENTFORGE_EDITOR_HOVER_CAPTURE) {
    await page.screenshot({path:process.env.INTENTFORGE_EDITOR_HOVER_CAPTURE,type:"jpeg",quality:78});
  }
  await inspect("return x+5;","x",3);
  await expect(hover).toContainText("1 scoped references");
  const nonSymbol=await position("return x+5;","5");
  await page.mouse.move(nonSymbol.x,nonSymbol.y);
  await expect(hover).toHaveCount(0);
  const call=await inspect("n+=inc(x);","inc",1);
  await page.mouse.click(call.x,call.y);
  await command("Go to lexical definition");
  await expect(activeLine).toHaveText("1");
  const inner=await inspect("n+=inc(x);","x",4);
  await page.mouse.click(inner.x,inner.y);
  await command("Find scoped references");
  const references=page.locator(".reference-zone-widget");
  await expect(references).toBeVisible();
  await expect(references.locator(".monaco-list-row .referenceMatch")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(references).toHaveCount(0);
  await editor.focus();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("// edited\n");
  await expect(code.filter({hasText:"n+=inc(x);"})).toBeVisible();
  await expect(page.getByText("2 scoped references · first use",{exact:true})).toHaveCount(0);
});

test("checks loop repair and real observed values with the private worker",async({page})=>{
  test.skip(!process.env.INTENTFORGE_VM_SOCKET,"Requires the private loopback worker");
  await page.goto("/learn");
  await page.getByText("Interactive exercises",{exact:true}).click();
  const library=page.getByRole("region",{name:"Interactive exercise library"});
  const chapters=library.getByRole("navigation");
  for (const [name,source] of [
    ["Correct a loop boundary","int f(){int a[3];a[0]=2;a[1]=4;a[2]=8;int s=0;for(int i=0;i<3;i++){s+=a[i];}return s;}"],
    ["Repair an arithmetic choice","int sum(int a,int b){return a+b;}"],
  ]) {
    await chapters.getByRole("button",{name,exact:true}).click();
    const editor=library.getByRole("textbox",{name:"Mini-C source editor",exact:true});
    await editor.focus();await page.keyboard.press("Control+A");await page.keyboard.insertText(source);
    await library.getByRole("button",{name:"Check exercise",exact:true}).click();
    await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Correct");
  }
  await chapters.getByRole("button",{name:"Compare expected and observed results",exact:true}).click();
  await library.getByRole("radio",{name:"2",exact:true}).check();
  await library.getByRole("button",{name:"Check exercise",exact:true}).click();
  await expect(library.getByRole("status",{name:"Exercise feedback"})).toContainText("Observed 2, expected 8");
  await expect(chapters).toContainText("3 / 8 exercises completed");
});

test("inspects and exports scoped program graphs with a movable viewport", async ({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int inc(int n){return n+1;}\nint f(int n){int value=inc(\n  n\n);return value;}");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"AST",exact:true}).click();
  await page.getByText("Show syntax hierarchy",{exact:true}).click();
  const section=page.getByRole("region",{name:"Syntax hierarchy",exact:true});
  await expect(section.getByRole("img",{name:"Syntax hierarchy minimap"})).toBeVisible();
  await section.getByLabel("Find evidence node").fill("FunctionDefinition");
  await section.getByRole("button",{name:"Next evidence match"}).click();
  const graph=section.getByRole("group",{name:"Program evidence graph"});
  const match=graph.getByRole("button",{name:"FunctionDefinition",pressed:true,exact:true});
  const original=await match.getAttribute("transform");
  await section.getByLabel("Evidence layout").selectOption("vertical");
  await expect(match).not.toHaveAttribute("transform",original!);
  await expect(section.getByRole("button",{name:/To .* · child/}).first()).toBeVisible();
  await section.getByRole("button",{name:"Collapse subtree",exact:true}).click();
  await expect(section.getByRole("button",{name:"Expand subtree",exact:true})).toBeVisible();
  await section.getByRole("button",{name:"Expand subtree",exact:true}).click();
  const svg=page.waitForEvent("download");
  await section.getByRole("button",{name:"Export evidence SVG",exact:true}).click();
  expect((await svg).suggestedFilename()).toBe("intentforge-ast.svg");
  await section.getByLabel("Evidence export scope").selectOption("viewport");
  const png=page.waitForEvent("download");
  await section.getByRole("button",{name:"Export evidence PNG",exact:true}).click();
  const exported=await png;
  expect(exported.suggestedFilename()).toBe("intentforge-ast.png");
  expect(await exported.failure()).toBeNull();

  await page.getByRole("button",{name:"Program Relationships",exact:true}).click();
  await page.getByLabel("Relationship function").selectOption("f");
  await page.getByText("Show call and argument graph",{exact:true}).click();
  const calls=page.getByRole("region",{name:"Call and argument graph",exact:true});
  await expect(calls.getByRole("img",{name:"Call and argument graph minimap"})).toBeVisible();
  await calls.getByRole("button",{name:"Argument 1 → n",exact:true}).click();
  await expect(calls.getByRole("button",{name:"Source line 3",exact:true})).toBeVisible();
  await calls.getByRole("button",{name:/From inc · parameter mapping/}).click();
  await expect(calls.getByRole("button",{name:"Source line 2",exact:true})).toBeVisible();
  await calls.getByRole("button",{name:"Collapse arguments",exact:true}).press("Enter");
  await expect(calls.getByRole("button",{name:"inc · 1 hidden",exact:true})).toBeVisible();
  await expect(calls.getByRole("button",{name:"Argument 1 → n",exact:true})).toHaveCount(0);
  await expect(calls.getByRole("button",{name:/From f · (direct call|may contribute to return)/})).toBeVisible();
  await calls.getByRole("button",{name:"Expand arguments",exact:true}).press("Enter");
  await expect(calls.getByRole("button",{name:"Argument 1 → n",exact:true})).toBeVisible();

  await page.getByRole("button",{name:"Dataflow",exact:true}).click();
  await page.getByText("Show dependency graph",{exact:true}).click();
  const dataflow=page.getByRole("region",{name:"Dependency graph",exact:true});
  await expect(dataflow.getByRole("img",{name:"Dependency graph minimap"})).toBeVisible();
  const dependency=page.waitForEvent("download");
  await dataflow.getByRole("button",{name:"Export evidence SVG",exact:true}).click();
  expect((await dependency).suggestedFilename()).toBe("intentforge-dependency.svg");
});

test("tracks bookmark line shifts and rejects unsupported source imports before replacing a draft", async ({page})=>{
  await page.goto("/compiler");
  const workspace=page.getByRole("region",{name:"Source workspace"});
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int f(){\n  return 4;\n}");
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("ArrowDown");
  await workspace.getByText("Editor tools",{exact:true}).click();
  await workspace.getByRole("button",{name:"Toggle line bookmark"}).click();
  await expect(workspace.getByRole("button",{name:"Bookmark 2",exact:true})).toBeVisible();
  await editor.focus();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("// header\n");
  await expect(workspace.getByRole("button",{name:"Bookmark 3",exact:true})).toBeVisible();

  const file=workspace.locator('input[type="file"]');
  await file.setInputFiles({name:"program.pdf",mimeType:"application/pdf",buffer:Buffer.from("int g(){return 0;}")});
  await expect(page.getByRole("status").filter({hasText:"Select a .c, .mc or .txt source file"})).toBeVisible();
  await expect(page.locator(".source-editor .view-lines")).toContainText("return 4");

  const sample={name:"sample.mc",mimeType:"text/plain",buffer:Buffer.from("int keep(){return 7;}")};
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.dismiss()),
    file.setInputFiles(sample),
  ]);
  await expect(page.locator(".source-editor .view-lines")).toContainText("return 4");
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.accept()),
    file.setInputFiles(sample),
  ]);
  await expect(page.locator(".source-editor .view-lines")).toContainText("return 7");
  await expect(workspace.getByRole("button",{name:"Bookmark 3",exact:true})).toHaveCount(0);
  const downloaded=page.waitForEvent("download");
  await workspace.getByRole("button",{name:"Export source"}).click();
  expect((await downloaded).suggestedFilename()).toBe("main.mc");
});

test("invalidates deleted bookmark anchors and verifies bounded local C and Mini-C file handling",async({page})=>{
  await page.goto("/compiler");
  const workspace=page.getByRole("region",{name:"Source workspace"});
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int f(){\n  int source=4;\n  return source;\n}");
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("ArrowDown");
  await workspace.getByText("Editor tools",{exact:true}).click();
  const toggle=workspace.getByRole("button",{name:"Toggle line bookmark",exact:true});
  await toggle.click();
  const bookmarked=workspace.getByRole("button",{name:"Bookmark 2",exact:true});
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox",{name:"Find a command"}).fill("Go to bookmark on line 2");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog",{name:"Search commands"})).toHaveCount(0);
  await expect(editor).toBeFocused();
  await expect(workspace.locator(".line-numbers.active-line-number")).toHaveText("2");
  await toggle.click();
  await expect(bookmarked).toHaveCount(0);
  await toggle.click();
  await bookmarked.click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Delete");
  await expect(bookmarked).toHaveCount(0);
  await expect(page.getByRole("status").filter({hasText:"Bookmarks cleared where source locations could not be preserved."})).toBeVisible();

  const file=workspace.locator('input[type="file"]');
  const editable=workspace.locator(".view-lines");
  const before=await editable.textContent();
  await file.setInputFiles({name:"bad.mc",mimeType:"text/plain",buffer:Buffer.from([0xc3,0x28])});
  await expect(page.getByRole("status").filter({hasText:"The selected file is not valid UTF-8 source."})).toBeVisible();
  await file.setInputFiles({name:"long.mc",mimeType:"text/plain",buffer:Buffer.alloc(48_001,32)});
  await expect(page.getByRole("status").filter({hasText:"Source files must be at most 48 KB."})).toBeVisible();
  expect(await editable.textContent()).toBe(before);

  await page.getByRole("combobox",{name:"Language",exact:true}).selectOption("clang");
  const c="int main(void) { return sizeof(int) > 0 ? 0 : 1; }\n";
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.accept()),
    file.setInputFiles({name:"sample.c",mimeType:"text/plain",buffer:Buffer.from(c)}),
  ]);
  await expect(page.getByRole("textbox",{name:"C source editor",exact:true})).toHaveCount(1);
  await expect(editable).toContainText("sizeof(int)");
  const result=page.waitForEvent("download");
  await workspace.getByRole("button",{name:"Export source",exact:true}).click();
  const downloaded=await result;
  expect(downloaded.suggestedFilename()).toBe("main.c");
  expect(await readFile((await downloaded.path())!,"utf-8")).toBe(c);
});

test("follows compiler-known calls and collapses real dependency components",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int shared;\nint inc(int n){shared=n;return shared;}\nint f(int n){int out=inc(n);return out;}");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program Relationships",exact:true}).click();
  await page.getByLabel("Relationship function").selectOption("f");
  await page.getByText("Show call and argument graph",{exact:true}).click();
  const calls=page.getByRole("region",{name:"Call and argument graph"});
  await calls.getByRole("button",{name:"Global shared",exact:true}).click();
  await expect(calls.getByRole("button",{name:"From f · possible global read and write"})).toBeVisible();
  await expect(calls.getByRole("button",{name:"Source line 1",exact:true})).toBeVisible();
  await calls.getByRole("button",{name:"inc",exact:true}).click();
  await calls.getByRole("button",{name:"Follow call to inc",exact:true}).click();
  await expect(page.getByLabel("Relationship function")).toHaveValue("inc");
  await page.getByRole("button",{name:"Dataflow",exact:true}).click();
  await page.getByText("Show dependency graph",{exact:true}).click();
  const dependency=page.getByRole("region",{name:"Dependency graph"});
  const graph=dependency.getByRole("group",{name:"Program evidence graph"});
  await expect(graph.getByRole("button").first()).toBeVisible();
  const count=await graph.getByRole("button").count();
  const edges=await graph.locator("path.evidence-link").count();
  expect(edges).toBeGreaterThan(0);
  await dependency.getByLabel("Collapse dependency component").selectOption({index:1});
  await expect(graph.getByRole("button",{name:/Dependency group/})).toBeVisible();
  expect(await graph.getByRole("button").count()).toBeLessThan(count);
  await dependency.getByRole("button",{name:"Expand dependency component",exact:true}).click();
  await expect(graph.getByRole("button")).toHaveCount(count);
  await expect(graph.locator("path.evidence-link")).toHaveCount(edges);
});

test("explores reaching definitions across functions and preserves lexical scope",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  const write=async(source:string)=>{
    await editor.focus();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText(source);
    await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  };
  await write("int f(int n){\n int x=0;\n if(n>0){\n  int x=2;\n  n+=x;\n } else { x=3; }\n return x;\n}\nint g(int value){return f(value);}");
  await page.getByRole("button",{name:"Dataflow",exact:true}).click();
  const functions=page.getByLabel("Dataflow function");
  const binding=page.getByLabel("Lexical binding");
  const table=page.getByRole("table",{name:"Reaching definitions"});
  const returns=page.getByRole("checkbox",{name:"Return uses only"});
  await functions.selectOption("f");
  await expect(page.getByText(/Complete within the bounded analysis domain/)).toBeVisible();
  const selectX=async(line:number)=>{
    const option=binding.getByRole("option",{name:new RegExp(`^x · declaration line ${line} ·`)});
    await binding.selectOption((await option.getAttribute("value"))!);
  };
  await selectX(2);
  await returns.check();
  await expect(table.getByRole("rowheader")).toHaveCount(2);
  await expect(table.getByRole("button",{name:/· line 7$/})).toHaveCount(2);
  await table.getByRole("button",{name:/· line 6$/}).click();
  await expect(editor).toBeFocused();
  await selectX(4);
  await expect(page.getByText("No reaching definitions recorded for this selection.")).toBeVisible();
  await returns.uncheck();
  await expect(table.getByRole("rowheader")).toHaveCount(1);
  await expect(table.getByRole("button",{name:/· line 5$/})).toBeVisible();
  await functions.selectOption("g");
  await expect(binding).toHaveValue("");
  await expect(table.getByRole("rowheader",{name:"value",exact:true})).toBeVisible();

  await write("int f(int n){"+ "n+=1;".repeat(65)+"return n;}");
  await expect(page.getByText(/Partial analysis. Some relationships may be missing./)).toBeVisible();
  await expect(table.getByRole("rowheader").first()).toBeVisible();
  await write("int f(){return ; broken}");
  await expect(page.getByText("Compiler errors prevent dataflow analysis.")).toBeVisible();
  await expect(table).toHaveCount(0);
});

test("shows conservative array initialization and recursive components in Research Lab", async ({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(
    "int f(int n){int a[4];a[0]=1;if(n>0)a[1]=2;return a[0];}\n"+
    "int even(int n){if(n<=0)return 1;return odd(n-1);}\n"+
    "int odd(int n){if(n<=0)return 0;return even(n-1);}",
  );
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program State",exact:true}).click();
  await page.getByLabel("State function").selectOption("f");
  const state=page.getByRole("region",{name:"Scrollable array initialization"});
  await expect(state).toBeVisible();
  await expect(state.getByRole("row").filter({hasText:"0, 1"}).getByRole("cell",{name:"1",exact:true})).toBeVisible();
  await state.getByRole("row").filter({hasText:"0, 1"}).getByRole("button",{name:/line 1$/}).click();

  await page.getByRole("button",{name:"Program Relationships",exact:true}).click();
  await page.getByLabel("Relationship function").selectOption("even");
  await expect(page.getByText("Recursive component · even, odd",{exact:true})).toBeVisible();
  await page.getByLabel("Relationship function").selectOption("f");
  await expect(page.getByText("Recursive component · even, odd",{exact:true})).toHaveCount(0);
});

test("compares genuine ambiguous candidates without treating rank as verification", async ({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Ambiguous interpolation repair",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Multiple compatible repairs"})).toBeVisible();
  await page.getByText("Intention evidence",{exact:true}).click();
  await page.getByText("Compare candidate evidence",{exact:true}).click();
  const comparison=page.getByRole("region",{name:/Candidate .* comparison/});
  await expect(comparison).toHaveCount(2);
  await expect(comparison.first().getByText(/Engine rank 1/)).toBeVisible();
  await expect(comparison.last().getByText(/Engine rank 2/)).toBeVisible();
  await expect(comparison.first().getByRole("heading",{name:"Proposed changes"})).toBeVisible();
  await expect(comparison.last().getByRole("heading",{name:"Contradicting observations"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Shared supporting evidence"})).toBeVisible();
  const candidate=page.getByRole("combobox",{name:"Evidence candidate"});
  const graph=page.getByRole("group",{name:"Intention evidence graph"});
  const candidateNodes=graph.getByRole("button",{name:/^Candidate ·/});
  await expect(candidateNodes).toHaveCount(2);
  await candidate.selectOption({index:1});
  await expect(candidateNodes).toHaveCount(1);
  const first=await candidateNodes.first().getAttribute("aria-label");
  await candidate.selectOption({index:2});
  await expect(candidateNodes).toHaveCount(1);
  await expect(candidateNodes.first()).not.toHaveAttribute("aria-label",first!);
  await candidate.selectOption({index:1});
  await expect(candidateNodes.first()).toHaveAttribute("aria-label",first!);
  // Change selection again without waiting for the intermediate graph to settle.
  for (const index of [2,1,2,1,2,1]) await candidate.selectOption({index});
  await expect(candidateNodes).toHaveCount(1);
  await expect(candidateNodes.first()).toHaveAttribute("aria-label",first!);
  await expect(page.getByRole("dialog",{name:"Review source change"})).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test("previews added and removed tokens in Monaco without editing the source", async ({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Suggested Fixes"})).toBeVisible();
  const workspace=page.getByRole("region",{name:"Source workspace"});
  await workspace.getByText("Editor tools",{exact:true}).click();
  await workspace.getByRole("button",{name:"Inline repair preview",exact:true}).click();
  await expect(workspace.locator(".inline-repair-preview")).toHaveText("-");
  await expect(workspace.locator(".inline-repair-addition")).toContainText("+");
  const evidence=workspace.getByRole("region",{name:"Inline repair evidence"});
  await expect(evidence).toContainText("Candidate");
  await evidence.getByRole("button",{name:"Open full repair diff"}).click();
  const diff=page.locator("#active-repair-diff");
  await expect(diff).toBeFocused();
  await diff.getByRole("button",{name:"Unified",exact:true}).click();
  await expect(diff.locator(".diff-unified [data-sign='−']")).toContainText("-");
  await expect(diff.locator(".diff-unified [data-sign='+']")).toContainText("+");
  await diff.getByRole("button",{name:"More context",exact:true}).click();
  await diff.getByRole("button",{name:"Side by side",exact:true}).click();
  await diff.getByRole("button",{name:"Less context",exact:true}).click();
  await expect(diff.locator(".repair-pair .removed mark")).toHaveText("-");
  await expect(diff.locator(".repair-pair .added mark")).toHaveText("+");
  await expect(page.getByRole("dialog",{name:"Review source change"})).toHaveCount(0);
  await workspace.getByRole("button",{name:"Inline repair preview",exact:true}).click();
  await expect(workspace.locator(".source-editor .view-lines")).toContainText("a - b");
  await workspace.getByRole("button",{name:"Inline repair preview",exact:true}).click();
  const editor=workspace.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("// changed\n");
  await expect(workspace.locator(".inline-repair-addition")).toHaveCount(0);
  await expect(evidence).toHaveCount(0);
});

test("shows separate authored and new documented results with their actual denominators",async({page})=>{
  await page.goto("/research");
  await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
  await page.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("development");
  await page.getByLabel("Benchmark cohort").selectOption("selection · mutations");
  await page.getByLabel("Benchmark profile").selectOption("semantic-v2");
  const table=page.getByRole("table",{name:"Benchmark metrics"});
  await expect(table.getByRole("row").filter({hasText:"semantic v2"})).toContainText("4/7");
  await page.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("extension");
  await page.getByLabel("Benchmark profile").selectOption("shipped-13");
  await expect(table.getByRole("row").filter({hasText:"shipped 13"})).toContainText("1/1");
  await page.getByLabel("Benchmark evidence mode").selectOption("code_only");
  await expect(table.getByRole("row").filter({hasText:"shipped 13"})).toContainText("0/1");
  await page.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("primeCache");
  await expect(page.getByRole("region",{name:"Benchmark dashboard"})).toContainText("84 cache and rank pairs");
  await page.getByLabel("Benchmark profile").selectOption("semantic-v2");
  await expect(table.getByRole("row").filter({hasText:"semantic v2"})).toContainText("0/1");
  await page.getByLabel("Inspect failed case").selectOption("semantic-v2/sympy-prime-cache/documented-defects");
  await expect(page.getByText("The frozen semantic profile does not support this program structure.")).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("region",{name:"Benchmark case source"}).focus();
  await expect(page.getByRole("region",{name:"Benchmark case source"})).toBeFocused();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("bitWidth");
  await expect(page.getByRole("region",{name:"Benchmark dashboard"})).toContainText("483 value and width pairs");
  await page.getByLabel("Benchmark profile").selectOption("semantic-v2");
  await expect(table.getByRole("row").filter({hasText:"semantic v2"})).toContainText("0/1");
  await page.getByLabel("Inspect failed case").selectOption("semantic-v2/boltons-bit-width/documented-defects");
  await expect(page.getByText("The frozen semantic profile found no compatible edit for the supplied examples.")).toBeVisible();
  await page.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("contractualDevelopment");
  await page.getByLabel("Benchmark cohort").selectOption("selection · mutations");
  await page.getByLabel("Benchmark profile").selectOption("contractual-v3");
  await expect(table.getByRole("row").filter({hasText:"contractual v3"})).toContainText("6/7");
  await page.getByLabel("Chart metric").selectOption("top");
  await expect(page.getByRole("img",{name:"Behavioral benchmark chart"})).toContainText("5/7");
});

test("presents fresh frozen defects without combining cohort denominators",async({page})=>{
  await page.goto("/research");
  await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
  const dashboard=page.getByRole("region",{name:"Benchmark dashboard"});
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("median");
  await expect(dashboard).toContainText("125 declared integer triples");
  const table=dashboard.getByRole("table",{name:"Benchmark metrics"});
  const v3=table.getByRole("row",{name:/contractual v3/});
  await expect(v3.getByRole("cell").nth(0)).toHaveText("0/1");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("1/1");
  await expect(table.getByRole("row",{name:/shipped 13/}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("shipped-13/cyberchef-median/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int middle");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("negativeSlice");
  await expect(dashboard).toContainText("216 declared integer triples");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/llama-cpp-negative-slice/documented-defects");
  await expect(dashboard.getByText("The frozen profile reached a bounded analysis limit.")).toBeVisible();
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("signedFraction");
  await expect(dashboard).toContainText("312 declared integer triples");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/commons-numbers-signed-fraction/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int compare_fraction");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("goBinomial");
  await expect(dashboard).toContainText("247 declared integer pairs");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("1/1");
  await expect(table.getByRole("row",{name:/shipped 13/}).getByRole("cell").nth(1)).toHaveText("1/1");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("juliaMod1");
  await expect(dashboard).toContainText("190 declared integer pairs");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/julia-mod1/documented-defects");
  await expect(dashboard.getByText("No candidate passed the required evidence checks")).toBeVisible();
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("pandasYearRange");
  await expect(dashboard).toContainText("84 declared sorted triples");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("mathjsSparseGcd");
  await expect(dashboard).toContainText("169 declared integer pairs");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/mathjs-sparse-gcd/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int sparse_cell_gcd");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("dartMoreLcm");
  await expect(dashboard).toContainText("288 declared integer pairs");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/dart-more-lcm/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int signed_multiple");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("rayBisect");
  await expect(dashboard).toContainText("63 declared input pairs");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/ray-bisect/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int first_schedule");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("sdlScissor");
  await expect(dashboard).toContainText("144 declared rectangles");
  await expect(v3.getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("contractual-v3/sdl-scissor/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int scissor_end");
  for (const [dataset, id, domain, recovery, signature] of [
    ["quteTab","qutebrowser-tab-parity","42 declared tab selections","1/1","int tab_color"],
    ["petgraphBound","petgraph-node-bound","192 declared occupancy inputs","1/1","int node_bound"],
    ["htopUid","htop-uid-width","27 declared UID inputs","0/1","int uid_width"],
    ["mplGlyph","matplotlib-terminal-glyph","81 declared glyph maps","1/1","int glyph_widths"],
    ["gncQuarter","gnucash-fiscal-quarter","288 declared month inputs","0/1","int fiscal_quarter"],
    ["daskLookback","dask-rolling-lookback","150 declared partition inputs","0/1","int partition_sum"],
    ["threeKeyframe","three-keyframe-origin","60 declared track inputs","0/1","int transform_track"],
    ["ttdSnow","openttd-road-snow","120 declared terrain inputs","0/1","bool road_snow"],
    ["processingLines","processing-stack-lines","144 declared frame inputs","0/1","int last_sketch_line"],
  ]) {
    await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption(dataset);
    await expect(dashboard).toContainText(domain);
    await expect(v3.getByRole("cell").nth(1)).toHaveText(recovery);
    await dashboard.getByLabel("Benchmark evidence mode").selectOption("code_only");
    await dashboard.getByLabel("Inspect failed case").selectOption(`contractual-v3/${id}/documented-defects`);
    await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText(signature);
    await dashboard.getByLabel("Benchmark evidence mode").selectOption("examples");
  }
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("cpythonTier");
  await expect(dashboard).toContainText("114 declared input pairs");
  await expect(v3).toHaveCount(0);
  await expect(table.getByRole("row",{name:"semantic v2",exact:false}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("semantic-v2/cpython-tier/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int first_trigger");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("gtestShard");
  await expect(dashboard).toContainText("28 declared shard inputs");
  await expect(table.getByRole("row",{name:/shipped 13/}).getByRole("cell").nth(1)).toHaveText("1/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("semantic-v2/googletest-shard-display/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int display_shard");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("narwhalsDuration");
  await expect(dashboard).toContainText("72 declared durations");
  await expect(table.getByRole("row",{name:/semantic v2/}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("semantic-v2/narwhals-duration-seconds/documented-defects");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int duration_seconds");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("tennisRound");
  await expect(dashboard).toContainText("94 declared pairings");
  await expect(table.getByRole("row",{name:/shipped 13/}).getByRole("cell").nth(1)).toHaveText("1/1");
  await expect(table.getByRole("row",{name:/bounded v4/}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("bounded-v4/tennis-round-robin/documented-defect");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int pairing");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("luantiSplit");
  await expect(dashboard).toContainText("128 declared split inputs");
  await expect(table.getByRole("row",{name:/bounded v4/}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("bounded-v4/luanti-trailing-split/documented-defect");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int split_count");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("itertoolsPad");
  await expect(dashboard).toContainText("64 declared integer pairs");
  await expect(v3).toHaveCount(0);
  await expect(table.getByRole("row",{name:/bounded v4/}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("ricciParity");
  await expect(dashboard).toContainText("97 declared integers");
  await expect(v3).toHaveCount(0);
  await expect(table.getByRole("row",{name:/bounded v4/}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("bounded-v4/ricci-signed-parity/documented-defect");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("bool is_odd");
  await dashboard.getByRole("combobox",{name:"Benchmark dataset",exact:true}).selectOption("phaserSelection");
  await expect(dashboard).toContainText("40 declared inputs");
  await expect(v3).toHaveCount(0);
  await expect(table.getByRole("row",{name:/bounded v4/}).getByRole("cell").nth(1)).toHaveText("0/1");
  await dashboard.getByLabel("Inspect failed case").selectOption("bounded-v4/phaser-zero-selection/documented-defect");
  await expect(dashboard.getByRole("region",{name:"Benchmark case source"})).toContainText("int selected_item");
});

test("keeps experimental semantic suggestions separate from shipped review",async({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Include experimental semantic evidence"}).check();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByText("Intention evidence",{exact:true}).click();
  const experiment=page.getByRole("region",{name:"Experimental semantic search"});
  await expect(experiment).toBeVisible();
  await experiment.getByText("Source-grounded hypotheses",{exact:true}).click();
  await expect(experiment).toContainText("return arithmetic");
  await experiment.getByText("Candidate 1 · 1 edits",{exact:true}).click();
  await expect(experiment).toContainText("runtime unverified");
  await expect(experiment.getByRole("button",{name:/apply/i})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Review Repair",exact:true})).toBeVisible();
});

test("compares only on explicit private request and retries a rejected busy response",async({page})=>{
  test.skip(!process.env.INTENTFORGE_VM_SOCKET,"Requires the private loopback worker");
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Include experimental semantic evidence"}).check();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByText("Intention evidence",{exact:true}).click();
  const experiment=page.getByRole("region",{name:"Experimental semantic search"});
  await experiment.getByText("Candidate 1 · 1 edits",{exact:true}).click();
  const compare=experiment.getByRole("button",{name:"Compare supplied tests on private worker",exact:true});
  await expect(compare).toBeVisible();
  const calls:string[]=[];
  let rejected=0;
  let mismatchedTests=false;
  await page.route("**/v1/behavioral-verification",async route=>{
    const request=route.request();
    if (request.method()!=="POST" || request.postDataJSON().compare_candidates!==false) {
      await route.continue();
      return;
    }
    if (!rejected) {
      rejected++;
      await route.fulfill({json:{availability:{status:"capacity_reached",detail:"The worker is busy."}}});
      return;
    }
    calls.push(request.postDataJSON().source);
    if (mismatchedTests) {
      const response=await route.fetch();
      const body=await response.json();
      expect(body.original.execution.vectors.length).toBeGreaterThan(0);
      body.original.execution.vectors[0].expected+=1;
      await route.fulfill({response,json:body});
      return;
    }
    await route.continue();
  });
  await expect(experiment.getByRole("status")).toHaveCount(0);
  expect(rejected).toBe(0);
  await compare.click();
  await expect(experiment.getByRole("status")).toContainText("Original · mismatches supplied tests");
  await expect(experiment.getByRole("status")).toContainText("Candidate · matches supplied tests");
  expect(rejected).toBe(1);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toMatch(/return a - b/);
  expect(calls[1]).toMatch(/return a \+ b/);
  await expect(page.locator(".source-editor .view-lines")).toContainText("a - b");
  await expect(experiment.getByRole("button",{name:/apply/i})).toHaveCount(0);

  mismatchedTests=true;
  await compare.click();
  await expect(experiment.getByRole("status")).toContainText("Private comparison evidence did not match this source, entry point, and test set.");
  expect(calls).toHaveLength(3);
  await expect(experiment.getByRole("button",{name:/apply/i})).toHaveCount(0);
});

test("distinguishes a selected contract and unlabelled inputs from private observations",async({page})=>{
  await page.goto("/intention");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int offset(int n){return n-1;}");
  await page.getByLabel("Use for analysis").selectOption("explicit");
  await page.getByLabel("Function",{exact:true}).fill("offset");
  await page.getByLabel("Return expression").fill("n+1");
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Include experimental semantic evidence"}).check();
  await page.getByLabel("Input domain (JSON)").fill('[{"minimum":4,"maximum":8}]');
  await page.getByLabel("Partial inputs (JSON)").fill("[[6]]");
  const pending=page.waitForResponse(response=>response.request().method()==="POST" &&
    response.url().endsWith("/v1/intention-analysis") && response.request().postDataJSON().include_experiment);
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  const body=await (await pending).json();
  expect(body.experiment.profile).toBe("phase15-contractual-v3");
  expect(body.experiment.decision).toBe("ABSTAIN");
  await page.getByText("Intention evidence",{exact:true}).click();
  const evidence=page.getByRole("region",{name:"Experimental semantic search"});
  await evidence.getByText("Candidate 1 · 1 edits",{exact:true}).click();
  await expect(evidence).toContainText("selected expression matches the contract · runtime unverified");
  await expect(evidence).toContainText("Input 6 · original static prediction 5");
  await expect(evidence.getByRole("button",{name:/apply|private worker/i})).toHaveCount(0);

  await page.getByLabel("Experimental profile",{exact:true}).selectOption("phase15-bounded-v4");
  await expect(evidence).toHaveCount(0);
  const pendingBounded=page.waitForResponse(response=>response.request().method()==="POST" &&
    response.url().endsWith("/v1/intention-analysis") &&
    response.request().postDataJSON().experiment_profile==="phase15-bounded-v4");
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  const bounded=await (await pendingBounded).json();
  expect(bounded.experiment.contract_domain).toMatchObject({status:"checked_returns",checked:5,size:5});
  expect(bounded.experiment.decision).toBe("ABSTAIN");
  const evidenceSummary=page.getByText("Intention evidence",{exact:true});
  if (!(await evidenceSummary.evaluate(summary=>summary.parentElement instanceof HTMLDetailsElement && summary.parentElement.open))) {
    await evidenceSummary.click();
  }
  await expect(evidence).toContainText("Checked static returns for all 5 declared inputs.");
  await expect(evidence.getByRole("button",{name:/apply|private worker/i})).toHaveCount(0);
});

test("inspects real array accesses and recursive frames by scrubbing without new runs",async({page})=>{
  test.skip(!process.env.INTENTFORGE_VM_SOCKET,"Requires the private loopback worker");
  let runs=0;
  page.on("request",request=>{
    if (request.method()==="POST" && request.url().endsWith("/v1/behavioral-verification")) runs++;
  });
  async function openTrace(example:string) {
    await page.goto("/learn");
    await page.getByRole("button",{name:`Try Example: ${example}`,exact:true}).click();
    await page.getByText("Advanced Settings",{exact:true}).click();
    await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
    const pending=page.waitForResponse(response=>response.request().method()==="POST" && response.url().endsWith("/v1/behavioral-verification"));
    await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
    const result=await (await pending).json();
    expect(result.availability.status).toBe("available");
    await page.getByRole("link",{name:"Research Lab",exact:true}).click();
    return {panel:page.getByRole("region",{name:"Execution trace playback"}), events:result.original.execution.playback.events};
  }
  async function scrub(panel:Locator, index:number) {
    const slider=panel.getByLabel("Trace position");
    await slider.press("Home");
    for (let step=0;step<index;step++) await slider.press("ArrowRight");
    await expect(slider).toHaveValue(String(index));
  }

  const array=await openTrace("An exclusive loop bound");
  const writes=array.events.filter((row:{vector:number})=>row.vector===0);
  const writeIndex=writes.findIndex((row:{changes:{name:string;operation:string;index:number|null}[]})=>
    row.changes.some(change=>change.name==="a" && change.operation==="write" && change.index===2));
  expect(writeIndex).toBeGreaterThan(0);
  await scrub(array.panel,writeIndex);
  await array.panel.locator("details summary").filter({hasText:/a · int\[\]/}).click();
  await expect(array.panel.getByText("Last modified index",{exact:false})).toContainText("2");
  await expect(array.panel.getByText("Observed write at index",{exact:false})).toContainText("2");
  await expect(array.panel.locator(".execution-cells li[data-changed]")).toContainText("[2]");
  await array.panel.getByRole("button",{name:"Previous step"}).click();
  await expect(array.panel.getByText("Observed write at index",{exact:false}).filter({hasText:"2"})).toHaveCount(0);
  await expect(array.panel.getByText("ARRAY_BOUNDS",{exact:true})).toBeVisible();
  await array.panel.getByRole("button",{name:"Jump to recorded fault"}).click();
  await expect(array.panel.locator(".execution-position")).toContainText("ARRAY_BOUNDS");

  const recursion=await openTrace("Recursive factorial");
  await recursion.panel.getByLabel("Input").selectOption("1");
  const second=recursion.events.filter((row:{vector:number})=>row.vector===1);
  const depthIndex=second.findIndex((row:{frame?:{parent?:string};changes:{storage?:string}[]})=>
    row.frame?.parent && row.changes.some(change=>change.storage==="parameter"));
  expect(depthIndex).toBeGreaterThan(0);
  await scrub(recursion.panel,depthIndex);
  await expect(recursion.panel.getByText(/Depth 2/)).toBeVisible();
  const parameter=recursion.panel.locator("details summary").filter({hasText:/n · int · parameter/});
  await expect(parameter).toContainText("parameter · 2");
  await recursion.panel.getByRole("button",{name:"factorial(3)",exact:true}).click();
  await expect(parameter).toContainText("parameter · 3");
  await recursion.panel.getByRole("button",{name:"First event"}).click();
  await expect(recursion.panel.getByText(/Depth 2/)).toHaveCount(0);
  expect(runs).toBe(2);
});

const runtimeCases = [
  {code:"DIVISION_BY_ZERO", source:"int f(){return 3/0;}"},
  {code:"INTEGER_OVERFLOW", source:"int f(){return 2147483647+1;}"},
  {code:"UNINITIALIZED_VALUE", source:"int f(){int a;return a;}"},
  {code:"STEP_LIMIT", source:"int f(){int i=0;while(i<10000){i++;}return i;}", truncated:true},
  {code:"MEMORY_CELLS", source:"int f(){int a[4096];int b[4096];return 1;}"},
  {code:"UNSUPPORTED_CONSTRUCT", source:"int f(){float n=0.0;return 0;}", unsupported:true},
] as const;

async function recordSource(page:Page, source:string, expected=0) {
  await page.goto("/intention");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(source);
  await page.getByLabel("Function",{exact:true}).fill("f");
  await page.getByLabel("Use for analysis").selectOption("examples");
  await page.getByText("Advanced Settings",{exact:true}).click();
  await page.getByLabel("Test cases (JSON)").fill(JSON.stringify([{args:[],expected_return:expected}]));
  await page.getByRole("button",{name:"Import JSON",exact:true}).click();
  await expect(page.getByLabel("Case 1 expected output",{exact:true})).toHaveValue(String(expected));
  await page.getByRole("checkbox",{name:"Record runtime trace when available"}).check();
  const pending=page.waitForResponse(response=>response.request().method()==="POST" &&
    response.url().endsWith("/v1/behavioral-verification"));
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  const payload=await (await pending).json();
  expect(payload.availability.status).toBe("available");
  await page.getByRole("link",{name:"Research Lab",exact:true}).click();
  return {payload, panel:page.getByRole("region",{name:"Execution trace playback"})};
}

test("shows a trace-shaped skeleton while loading a real recorded execution",async({page})=>{
  test.skip(!process.env.INTENTFORGE_VM_SOCKET,"Requires the private loopback worker");
  let releaseTrace=()=>{};
  const pending=new Promise<void>(resolve=>{releaseTrace=resolve;});
  await page.route(/\/ExecutionPlayback(?:\.tsx(?:\?|$)|-[^/]+\.js$)/,async route=>{
    await pending;
    await route.continue();
  });
  try {
    const {panel}=await recordSource(page,"int f(){return 5;}",5);
    await expect(page.getByRole("status",{name:"Loading execution trace…"})).toBeVisible();
    await expect(panel).toHaveCount(0);
    releaseTrace();
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Matches supplied expectation",{exact:false})).toBeVisible();
    await expect(page.getByRole("status",{name:"Loading execution trace…"})).toHaveCount(0);
  } finally {
    releaseTrace();
  }
});

for (const fixture of runtimeCases) {
  test(`shows the private worker's ${fixture.code} evidence in Research`,async({page})=>{
    test.skip(!process.env.INTENTFORGE_VM_SOCKET,"Requires the private loopback worker");
    const {payload,panel}=await recordSource(page,fixture.source);
    expect(payload.original.execution.issue.code).toBe(fixture.code);
    await expect(panel.getByText(fixture.code,{exact:true})).toBeVisible();
    await expect(panel.getByRole("button",{name:"Show runtime location"})).toBeVisible();
    if ("truncated" in fixture) {
      expect(payload.original.execution.playback.truncated).toBe(true);
      await expect(panel.getByText("Recording reached its limit.",{exact:false})).toBeVisible();
      await expect(panel.getByRole("button",{name:"Jump to recorded fault"})).toHaveCount(0);
    } else if ("unsupported" in fixture) {
      expect(payload.original.status).toBe("EXECUTION_UNSUPPORTED");
      await expect(panel.getByText("No recorded events for this input.")).toBeVisible();
    } else {
      await panel.getByRole("button",{name:"Jump to recorded fault"}).click();
      await expect(panel.locator(".execution-position")).toContainText(fixture.code);
    }
  });
}

test("synchronizes real source and CFG while inspecting shadowed history and interrupting playback",async({page})=>{
  test.skip(!process.env.INTENTFORGE_VM_SOCKET,"Requires the private loopback worker");
  const source="int f(){\n int value=1;\n if(value>0){\n  int value;\n  value=6;\n }\n value+=2;\n return value;\n}";
  let runs=0;
  page.on("request",request=>{
    if (request.method()==="POST" && request.url().endsWith("/v1/behavioral-verification")) runs++;
  });
  const {payload,panel}=await recordSource(page,source,3);
  const events:import("../src/product/ExecutionPlayback").RecordedEvent[]=payload.original.execution.playback.events;
  const range=panel.getByLabel("Trace position");
  const seek=async(index:number)=>{
    expect(index).toBeGreaterThan(-1);
    await range.fill(String(index));
    await expect(range).toHaveValue(String(index));
  };
  const branch=events.findIndex(row=>row.edge?.endsWith(":true"));
  await seek(branch);
  await expect(panel.locator(".execution-position")).toContainText("Exact CFG");
  const block=Number(events[branch].block?.split(":").at(-1));
  await expect(page.locator(`[data-trace=true][data-block="${block}"]`)).toHaveCount(1);
  await expect(page.locator(".trace-source-span").first()).toBeVisible();
  await panel.getByRole("checkbox",{name:"Follow source"}).uncheck();
  await expect(page.locator(".trace-source-span")).toHaveCount(0);
  await expect(page.locator(`[data-trace=true][data-block="${block}"]`)).toHaveCount(1);
  await panel.getByRole("checkbox",{name:"Follow source"}).check();

  const inside=events.findIndex(row=>row.changes.some(change=>change.name==="value" && change.value===6));
  await seek(inside);
  const local=panel.locator("details summary").filter({hasText:"declared on line 4"});
  const outer=panel.locator("details summary").filter({hasText:"declared on line 2"});
  await expect(outer).toContainText("local · 1");
  await expect(local).toContainText("local · 6");
  await local.click();
  await panel.getByRole("button",{name:/Event .* declare · Uninitialized/}).click();
  await expect(local).toContainText("Uninitialized");
  await expect(page.locator('[data-trace=true][data-block]')).toHaveCount(0);

  await panel.getByLabel("Speed").selectOption("0.25");
  await panel.getByRole("button",{name:"Play trace"}).click();
  const beforeHidden=await range.inputValue();
  const changeVisibility=async(hidden:boolean)=>page.evaluate(value=>{
    Object.defineProperty(document,"hidden",{value,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
  },hidden);
  await changeVisibility(true);
  await expect(panel.getByRole("button",{name:"Play trace"})).toBeEnabled();
  await changeVisibility(false);
  await expect(range).toHaveValue(beforeHidden);
  await panel.getByRole("button",{name:"Play trace"}).click();
  await panel.getByLabel("Speed").selectOption("4");
  await range.press("End");
  await expect(local).toHaveCount(0);
  await expect(panel.getByText("Matches supplied expectation",{exact:false})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Replay trace"})).toBeEnabled();
  await range.press("Home");
  await expect(range).toHaveValue("0");
  expect(runs).toBe(1);
});

test("shows source-linked inductive loop evidence without runtime claims",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int move(int n){while(n<=-2){n+=5;}\nfor(int i=0;i<8;i+=3){}return n;}");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program State",exact:true}).click();
  const evidence=page.getByRole("region",{name:"Proven loop invariants"});
  await expect(evidence).toContainText("n changes by 5. On condition exit after at least one iteration, n is between -1 and 3.");
  await expect(evidence).toContainText("At most 3 updates from the entry range [0, 0].");
  await expect(evidence).toContainText("From those entries, a condition exit leaves i in [9, 9].");
  await evidence.getByRole("button",{name:"Loop on line 1"}).click();
  await expect(editor).toBeFocused();
});

test("distinguishes guarded and conditional array scan bounds",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int f(int n){\nint a[8];int b[4];\nif(n<0||n>8)return 0;\nfor(int i=0;i<n;i++){a[i]=i;b[i]=i;}return 1;}");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program State",exact:true}).click();
  const evidence=page.getByRole("region",{name:"Logical array scan regions"});
  await expect(evidence).toContainText("a scans [0, n). Source guards prove the capacity bound.");
  await expect(evidence).toContainText("b scans [0, n). Requires 0 ≤ n ≤ 4.");
  await evidence.getByRole("button",{name:"Guard on line 3"}).click();
  await expect(editor).toBeFocused();
});

test("shows bounded return contracts across direct forwarding calls",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("int top(int x){return middle(x);}\nint middle(int x){return clamp(x);}\nint clamp(int x){if(x<-2)return -2;if(x>5)return 5;return x;}\nint unknown(int x){return x+9;}");
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program Relationships",exact:true}).click();
  await page.getByLabel("Relationship function").selectOption("top");
  const bounds=page.getByRole("region",{name:"Successful integer return bounds"});
  await expect(bounds).toContainText("Every successful return is within [-2, 5]. Includes bounds from middle.");
  await bounds.getByRole("button",{name:"Return on line 1"}).click();
  await expect(editor).toBeFocused();
  await page.getByLabel("Relationship function").selectOption("unknown");
  await expect(bounds).toHaveCount(0);
});

test("pans and zooms a populated graph with emulated touch",async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
  try {
    const page=await context.newPage();
    await page.goto("/research");
    await page.getByRole("button",{name:"Run Research Analysis",exact:true}).tap();
    const graph=page.getByRole("group",{name:"Control-flow graph",exact:true});
    await expect(graph.locator("[data-block]").first()).toBeVisible();
    await page.getByRole("button",{name:"Zoom in",exact:true}).tap();
    await expect(graph).toHaveAttribute("data-zoom","1.25");
    const zoomOut=page.getByRole("button",{name:"Zoom out",exact:true});
    await zoomOut.evaluate(button=>button.scrollIntoView({block:"center",behavior:"instant"}));
    await zoomOut.tap();
    await expect(graph).toHaveAttribute("data-zoom","1");
    const initial=await graph.getAttribute("data-pan-x");
    await graph.scrollIntoViewIfNeeded();
    const point=await graph.evaluate(element=>{
      const box=element.getBoundingClientRect();
      const x=Math.round(box.left+30);
      const y=Math.round(box.top+box.height/2);
      const target=document.elementFromPoint(x,y);
      if (!target || !element.contains(target) || target.closest("[data-block]")) {
        throw new Error("Could not find a visible graph background for the gesture.");
      }
      return {x,y};
    });
    const input=await context.newCDPSession(page);
    await input.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
    await input.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:point.x+55,y:point.y}]});
    await input.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect(graph).not.toHaveAttribute("data-pan-x",initial!);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    await context.close();
  }
});

test("final frozen dashboard, downloads and print agree across three cohorts", async ({page})=>{
  await page.goto("/research");
  await page.getByRole("button",{name:"Benchmarks",exact:true}).click();
  await page.getByRole("button",{name:"Final frozen comparisons",exact:true}).click();
  const view=page.getByRole("region",{name:"Final frozen comparisons"});
  for (const [profile, hits] of [["semantic-v2",2],["contractual-v3",5],["bounded-v4",1]] as const) {
    await view.getByRole("combobox",{name:"Final cohort"}).selectOption(profile);
    const metric=view.getByRole("table",{name:"Guided final metrics",exact:true})
      .getByRole("row",{name:/Top-ranked held-out recovery/});
    await expect(metric.getByRole("cell").nth(0)).toContainText(`${hits}/20`);
    await expect(metric.getByRole("cell").nth(1)).toContainText(profile==="bounded-v4"?"2/20":"3/20");
    const [json]=await Promise.all([page.waitForEvent("download"),view.getByRole("button",{name:"Export final JSON"}).click()]);
    const exported=JSON.parse(await readFile((await json.path())!, "utf8"));
    const original=JSON.parse(await readFile(new URL(`../../benchmarks/reports/phase15-final-${profile}.json`, import.meta.url),"utf8"));
    expect(exported.report).toEqual(original);
    expect(Object.keys(exported.comparison.families.examples)).toHaveLength(20);
    expect(exported.comparison.evidence.examples.top_one.held_out).toEqual(original.evidence.examples.top1);
    expect(exported.supplement.results.modes.examples.summary.matched_defects).toBe(20);
    expect(exported.supplement.results.modes.examples.summary.rankers.deterministic.top1).toBe(hits);
    await expect(view.getByRole("table",{name:"Guided rankers"}).getByRole("row",{name:/^deterministic/}))
      .toContainText(`${hits}/20`);
    await expect(view.getByRole("table",{name:"Explicit contract results"})).toContainText(
      profile === "semantic-v2" ? "unsupported explicit contract" : "compatible contract");

    const [csv]=await Promise.all([page.waitForEvent("download"),view.getByRole("button",{name:"Export final CSV"}).click()]);
    const cells = await readFile((await csv.path())!, "utf8");
    expect(cells).toContain(`"/report/evidence/examples/top1/experimental","${hits}"`);
    expect(cells).toContain(`"/supplement/results/modes/examples/summary/rankers/deterministic/top1","${hits}"`);
    await page.emulateMedia({media:"print"});
    await expect(metric).toBeVisible();
    await expect(metric).toContainText(`${hits}/20`);
    await expect(view.getByRole("table",{name:"Final performance"})).toBeVisible();
    await expect(view.getByRole("table",{name:"Code-only recommendation ablations"})).toBeVisible();
    await expect(view.getByRole("table",{name:"Code-only supplementary resources"})).toBeVisible();
    await expect(view.getByRole("table",{name:"Explicit contract results"})).toBeVisible();
    await expect(view.getByRole("table",{name:"Observed analysis limits"})).toBeVisible();
    const contractCount = {"semantic-v2": 5, "contractual-v3": 6, "bounded-v4": 3}[profile];
    expect(exported.explicit_limits.contracts).toHaveLength(contractCount);
    expect(Object.keys(exported.explicit_limits.excluded)).toHaveLength(20 - contractCount);
    await expect(view.getByText(`${contractCount}/20 pairs have a contract replay.`)).toBeVisible();
    for (const [index, contract] of exported.explicit_limits.contracts.entries()) {
      await expect(view.getByRole("rowgroup").filter({hasText: contract.case})).toHaveCount(1);
      expect(cells).toContain(`"/explicit_limits/contracts/${index}/case","${JSON.stringify(contract.case).replaceAll('"', '""')}"`);
    }
    expect(exported.explicit_limits.limits.examples[profile].calls).toBe(40);


    await expect(view.getByRole("button",{name:"Print final report"})).toBeHidden();
    await page.emulateMedia({media:"screen"});
  }
});
