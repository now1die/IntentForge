import { expect, test } from "@playwright/test";

test("workspace split persists and opening source focus keeps Monaco mounted", async ({page}) => {
  await page.goto("/compiler");
  const splitter = page.getByRole("separator",{name:"Resize source panel"});
  await expect(page.locator(".source-editor .view-lines")).toBeVisible({timeout:15_000});
  const before = (await page.locator(".source-column").boundingBox())!.width;
  await splitter.focus();
  await splitter.press("ArrowRight");
  await expect(splitter).toHaveAttribute("aria-valuenow","59");
  expect((await page.locator(".source-column").boundingBox())!.width).toBeGreaterThan(before);
  const trigger = page.getByRole("button",{name:"Focus source editor"});
  const identity = await page.locator(".monaco-editor").elementHandle();
  await trigger.click();
  const dialog = page.getByRole("dialog",{name:"Source editor"});
  await expect(dialog.getByRole("button",{name:"Exit focus mode"})).toBeFocused();
  expect(await page.locator(".monaco-editor").evaluate((node,original)=>node===original,identity!)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.reload();
  await expect(splitter).toHaveAttribute("aria-valuenow","59");
});

test("command palette restores editor focus and navigates to a lazy lesson search", async ({page}) => {
  await page.goto("/compiler");
  const editor = page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox",{name:"Find a command"});
  await expect(search).toBeFocused();
  await search.fill("approve");
  await expect(page.getByText("No matching commands.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Control+k");
  await search.fill("search examples");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.getByRole("searchbox",{name:"Search examples"})).toBeFocused();
});

test("research toolbar remains one group and graph focus preserves the selected block and fit", async ({page}) => {
  await page.goto("/research");
  const run = page.getByRole("button",{name:"Run Research Analysis"});
  const engine = page.getByRole("combobox",{name:"Engine"});
  expect(Math.abs((await run.boundingBox())!.y-(await engine.boundingBox())!.y)).toBeLessThan(8);
  await run.click();
  const graph=page.getByRole("group",{name:"Control-flow graph"});
  const condition=graph.getByRole("button",{name:/Conditional/}).first();
  await condition.click();
  await expect(condition).toHaveAttribute("aria-pressed","true");
  const bounds=await graph.boundingBox();
  const trigger=page.getByRole("button",{name:"Focus control-flow graph"});
  await trigger.click();
  const dialog=page.getByRole("dialog",{name:"Control-flow graph"});
  await expect(dialog).toBeVisible();
  expect((await graph.boundingBox())!.width).toBeGreaterThan(bounds!.width);
  await expect(condition).toHaveAttribute("aria-pressed","true");
  const block=page.getByRole("complementary",{name:"Selected block"});
  const next=block.getByRole("button",{name:/^B\d+$/}).first();
  const name=await next.innerText();
  await next.click();
  await expect(block.getByRole("heading",{name:`Block ${name}`})).toBeVisible();
  await dialog.getByRole("button",{name:"Fit graph"}).click();
  await expect(graph).toHaveAttribute("data-zoom","1");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  for (const width of [1440,768,390]) {
    await page.setViewportSize({width,height:900});
    const tabs=page.getByRole("group",{name:"Research sections"});
    await tabs.getByRole("button",{name:"Control-flow graph"}).focus();
    await page.keyboard.press("End");
    const ablation=tabs.getByRole("button",{name:"Ablation Studies"});
    await expect(ablation).toBeFocused();
    await ablation.press("Enter");
    await expect(page.getByRole("heading",{name:"Ablation Studies",exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
});

test("Learn sorts real lessons and copies complete source", async ({page,context}) => {
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.goto("/learn");
  const cards=page.locator("[data-lesson]");
  await page.getByLabel("Sort by").selectOption("title");
  const headings=await cards.getByRole("heading").allTextContents();
  expect(headings).toEqual([...headings].sort((a,b)=>a.localeCompare(b)));
  const card=cards.filter({has:page.getByRole("heading",{name:"A correct program",exact:true})});
  await card.getByText("Preview source",{exact:true}).click();
  await card.getByRole("button",{name:"Copy full source for A correct program"}).click();
  await expect(card.getByRole("status")).toHaveText("Copied");
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain("return");
});

test("repair diff switches modes and focus without changing source or granting approval", async ({page}) => {
  await page.goto("/learn");
  await page.getByRole("button",{name:"Try Example: Addition or subtraction?",exact:true}).click();
  await page.getByRole("button",{name:"Analyze Intention",exact:true}).click();
  await expect(page.getByRole("button",{name:"Review Repair",exact:true})).toBeEnabled();
  await page.getByRole("button",{name:"Unified",exact:true}).click();
  await expect(page.getByText("Before and after",{exact:true})).toBeVisible();
  await expect(page.locator('.diff-unified [data-sign="+"] mark')).toHaveText("+");
  await page.getByRole("button",{name:"Focus repair comparison"}).click();
  await expect(page.getByRole("dialog",{name:"Repair comparison"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".source-editor .view-lines")).toContainText("a - b");
  await expect(page.getByRole("button",{name:"Apply Reviewed Repair"})).toHaveCount(0);
});
