import { expect, test } from "@playwright/test";

test("keeps rejected and approved repairs as separate historical source and requirement records",async({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  const analyze=page.getByRole("button",{name:"Analyze Intention",exact:true});
  await analyze.click();
  await page.getByRole("button",{name:"Keep Original",exact:true}).click();
  await page.getByText(/Repair history \d+ events/).click();
  const timeline=page.getByRole("region",{name:"Repair timeline"});
  const declined=timeline.getByRole("button",{name:/Original retained/});
  await declined.click();
  const list=timeline.getByRole("list",{name:"Analysis and decisions"});
  const stageOffset=()=>list.evaluate(node=>node.style.getPropertyValue("--current-stage"));
  const initialStage=await stageOffset();
  expect(initialStage).toMatch(/px$/);
  await timeline.getByText("Recorded analysis identity",{exact:true}).click();
  const oldAnalysis=await timeline.locator("dd code").first().innerText();
  await timeline.getByText("Authored expectations",{exact:true}).click();
  await expect(timeline).toContainText("5, 3 → 8");
  await page.getByLabel("Case 1 a",{exact:true}).fill("6");
  await page.getByLabel("Case 1 expected output",{exact:true}).fill("9");
  await analyze.click();
  const review=page.getByRole("button",{name:"Review Repair",exact:true});
  await expect(review).toBeEnabled();
  await expect(declined).toHaveAttribute("aria-pressed","true");
  await expect(timeline.locator("[aria-current=step]")).not.toContainText("Original retained");
  await expect.poll(stageOffset).not.toBe(initialStage);
  if (process.env.INTENTFORGE_VM_SOCKET) {
    await timeline.getByRole("button",{name:/Behavioral verification/}).last().click();
    await timeline.getByText("Recorded worker results",{exact:true}).click();
    await expect(timeline).toContainText("mismatches supplied tests · 3 observations");
    await expect(timeline).toContainText("matches supplied tests · 3 observations");
  }

  await review.click();
  const confirm=page.getByRole("button",{name:"Apply Reviewed Repair",exact:true});
  await expect(page.locator(".source-editor .view-lines")).toContainText("a - b");
  await confirm.click();
  await expect(page.locator(".source-editor .view-lines")).toContainText("a + b");
  const approved=timeline.getByRole("button",{name:/Repair approved/});
  await expect(timeline.locator("[aria-current=step]")).toContainText("Compiler analysis");
  await approved.click();
  await timeline.getByText("Recorded analysis identity",{exact:true}).click();
  expect(await timeline.locator("dd code").first().innerText()).not.toBe(oldAnalysis);
  await timeline.getByText("Authored expectations",{exact:true}).click();
  await expect(timeline).toContainText("6, 3 → 9");
  await timeline.getByRole("button",{name:"Unified",exact:true}).click();
  const diff=timeline.getByLabel("Unified snapshot diff",{exact:true});
  await expect(diff.locator('[data-diff="removed"] mark')).toHaveText("-");
  await expect(diff.locator('[data-diff="added"] mark')).toHaveText("+");
  if (process.env.INTENTFORGE_TIMELINE_CAPTURE) {
    await timeline.screenshot({path:process.env.INTENTFORGE_TIMELINE_CAPTURE,type:"jpeg",quality:78});
  }
  const comparison=timeline.getByRole("combobox",{name:"Compare snapshot with"});
  const recorded=await comparison.getByRole("option",{name:/^Approved repair/}).getAttribute("value");
  await comparison.selectOption(recorded!);
  await expect(timeline.locator(".repair-diff mark").filter({hasText:"+"})).toBeVisible();
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect.poll(()=>list.evaluate(node=>getComputedStyle(node,"::before").transitionProperty)).toBe("none");

  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.accept()),
    timeline.getByRole("button",{name:"Restore snapshot",exact:true}).click(),
  ]);
  await expect(page.locator(".source-editor .view-lines")).toContainText("a - b");
  await expect(confirm).toHaveCount(0);
  await expect(timeline.getByRole("button",{name:/Snapshot restored/})).toHaveAttribute("aria-current","step");
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.accept()),
    timeline.getByRole("button",{name:"Clear session history",exact:true}).click(),
  ]);
  await expect(page.getByText("No history recorded in this session.",{exact:true})).toBeVisible();
});

test("compares two recorded interpolation candidates without applying either",async({page})=>{
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Ambiguous interpolation repair",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await page.getByText(/Repair history \d+ events/).click();
  const timeline=page.getByRole("region",{name:"Repair timeline"});
  await timeline.getByRole("button",{name:/Candidate generation/}).click();
  const baseline=timeline.getByRole("combobox",{name:"Base for comparison"});
  await baseline.selectOption({index:1});
  const current=timeline.getByRole("combobox",{name:"Compare snapshot with"});
  const alternative=current.getByRole("option",{name:/^Candidate 2 ·/});
  await current.selectOption((await alternative.getAttribute("value"))!);
  await timeline.getByRole("button",{name:"Unified",exact:true}).click();
  const diff=timeline.getByLabel("Unified snapshot diff");
  await expect(diff.locator('mark').filter({hasText:/\S/}).first()).toBeVisible();
  await expect(diff.locator('[data-diff="added"]')).not.toHaveCount(0);
  await expect(diff.locator('[data-diff="removed"]')).not.toHaveCount(0);
  await expect(timeline.getByRole("button",{name:/apply/i})).toHaveCount(0);
});

test("scopes approval and history to the restored draft across workspaces",async({page})=>{
  const destination=(name:string)=>page.getByRole("navigation",{name:"Primary navigation"}).getByRole("link",{name,exact:true});
  const review=page.getByRole("button",{name:"Review Repair",exact:true});
  const analyze=page.getByRole("button",{name:"Analyze Intention",exact:true});
  const source=page.locator(".source-editor .view-lines");
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await analyze.click();
  await review.click();
  await page.getByRole("dialog",{name:"Review source change"}).getByRole("button",{name:"Cancel",exact:true}).click();
  await page.getByRole("button",{name:"Keep Original",exact:true}).click();
  await destination("Research Lab").click();
  await expect(source).toContainText("a - b");
  await expect(page.getByRole("heading",{name:"Expected Behavior",exact:true})).toBeVisible();
  await expect(page.getByRole("table").getByRole("cell",{name:"[5,3]",exact:true})).toBeVisible();
  await destination("Compiler").click();
  const language=page.getByRole("combobox",{name:"Language",exact:true});
  await language.selectOption("clang");
  await expect(source).toContainText("a - b");
  await language.selectOption("mini");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("// current draft\n");
  await destination("Intention").click();
  await expect(page.getByLabel("Case 1 expected output",{exact:true})).toHaveValue("8");
  await expect(review).toHaveCount(0);
  await page.getByText(/Repair history \d+ events/).click();
  const history=page.getByRole("region",{name:"Repair timeline"});
  await history.getByRole("button",{name:/Original retained/}).click();
  await Promise.all([
    page.waitForEvent("dialog").then(dialog=>dialog.accept()),
    history.getByRole("button",{name:"Restore snapshot",exact:true}).click(),
  ]);
  await expect(source).toContainText("a - b");
  await expect(source).not.toContainText("current draft");
  await expect(page.getByLabel("Case 1 expected output",{exact:true})).toHaveValue("8");
  await expect(review).toHaveCount(0);
  await analyze.click();
  await expect(review).toBeEnabled();
  await expect(page.getByRole("dialog",{name:"Review source change"})).toHaveCount(0);
});
