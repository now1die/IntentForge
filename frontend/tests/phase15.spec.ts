import { expect, test } from "@playwright/test";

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
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByText("Intention evidence",{exact:true}).click();
  const graph=page.getByRole("group",{name:"Intention evidence graph"});
  await expect(graph).toBeVisible();
  await expect(graph.locator("[data-relationship=supports]").first()).toBeAttached();
  await page.getByRole("button",{name:"List view",exact:true}).click();
  await page.getByRole("button",{name:/validation · Candidate passed compiler validation/}).first().click();
  await expect(page.getByRole("region",{name:"Selected intention evidence"})).toContainText("mini-c-compiler");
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

test("records a declined repair and restores a history snapshot as a fresh draft", async ({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByRole("button",{name:"Keep Original",exact:true}).click();
  await page.getByText(/Repair history \d+ events/).click();
  const timeline=page.getByRole("region",{name:"Repair timeline"});
  await expect(timeline.getByRole("button",{name:/Requirements/})).toBeVisible();
  await timeline.getByRole("button",{name:/Original retained/}).click();
  await expect(timeline.getByText(/Declined candidate/)).toBeVisible();
  await timeline.getByRole("button",{name:"Restore snapshot"}).click();
  await expect(page.getByRole("status").filter({hasText:"Snapshot restored"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Review Repair",exact:true})).toHaveCount(0);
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
