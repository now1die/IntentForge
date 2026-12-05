import { expect, test } from "@playwright/test";

test("follows reported argument bindings and return dependencies across calls",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText([
    "int first(int kept, int unused){return kept;}",
    "int constant(int ignored){return 4;}",
    "int f(int n, int other){",
    "  int local=n;",
    "  constant(other);",
    "  return first(local, other);",
    "}",
  ].join("\n"));
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program Relationships",exact:true}).click();
  await page.getByLabel("Relationship function").selectOption("f");
  await page.getByText("Show call and argument graph",{exact:true}).click();
  const graph=page.getByRole("region",{name:"Call and argument graph"});
  await graph.getByRole("button",{name:"Result of first",exact:true}).click();
  await expect(graph.getByRole("button",{name:"From Argument 1 → kept · callee return may depend on argument",exact:true})).toBeVisible();
  await expect(graph.getByRole("button",{name:/From Argument 2/})).toHaveCount(0);
  await graph.getByRole("button",{name:"To Return of f · may feed caller return",exact:true}).click();
  await expect(graph.getByRole("button",{name:"Source line 6",exact:true})).toBeVisible();
  await graph.getByRole("button",{name:"Argument 1 → kept",exact:true}).click();
  await graph.getByRole("button",{name:"To Binding local · argument reads binding",exact:true}).click();
  await graph.getByRole("button",{name:"Source line 4",exact:true}).click();
  await expect(editor).toBeFocused();
  await graph.getByRole("button",{name:"Result of constant",exact:true}).click();
  await expect(graph.getByRole("button",{name:/may feed caller return|callee return may depend on argument/})).toHaveCount(0);
  await page.getByText("f → constant",{exact:true}).click();
  await expect(page.getByText("The bounded summary found no argument dependencies for the callee return.",{exact:true})).toBeVisible();
});

test("links guarded prefix initialization and transitive callee effects",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText([
    "int total;",
    "int bump(int value){total+=value;return total;}",
    "int forward(int value){return bump(value);}",
    "int run(int n){int a[8];if(n<0||n>8)return 0;",
    "  for(int i=0;i<n;i++){a[i]=i;}",
    "  return forward(n);}",
  ].join("\n"));
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program State",exact:true}).click();
  await page.getByLabel("State function").selectOption("run");
  const region=page.getByRole("region",{name:"Logical array scan regions"});
  await expect(region).toContainText("Every cell in this prefix is initialized when the loop exits through its guard.");
  await page.getByRole("button",{name:"Program Relationships",exact:true}).click();
  await page.getByText("run → forward",{exact:true}).click();
  await expect(page.getByRole("button",{name:"Callee may read total"})).toBeVisible();
  await page.getByRole("button",{name:"Callee may write total"}).click();
  await expect(editor).toBeFocused();
  await expect(page.locator(".source-editor .line-numbers.active-line-number")).toHaveText("1");
});

test("shows guarded and unresolved preconditions for returned array reads",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText([
    "int guarded(int n){int a[6];",
    "  if(n<-1||n>4)return 0;",
    "  return a[n+1];}",
    "int unguarded(int n){int a[6];return a[n+1];}",
  ].join("\n"));
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program State",exact:true}).click();
  await page.getByLabel("State function").selectOption("guarded");
  const evidence=page.getByRole("region",{name:"Array read preconditions"});
  await expect(evidence).toContainText("requires n in [-1, 4]. Source guards establish this range.");
  await evidence.getByRole("button",{name:"Guard on line 2"}).click();
  await expect(editor).toBeFocused();
  await page.getByLabel("State function").selectOption("unguarded");
  await expect(evidence).toContainText("The analysis found no proof of the full range.");
  await expect(evidence.getByRole("button",{name:/Guard on line/})).toHaveCount(0);
});

test("distinguishes callee-established values from later caller writes",async({page})=>{
  await page.goto("/research");
  const editor=page.getByRole("textbox",{name:"Mini-C source editor",exact:true});
  await editor.focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText([
    "int total;",
    "int startup(){total=7;return 0;}",
    "int forward(){return startup();}",
    "int run(){forward();total=9;return 0;}",
  ].join("\n"));
  await page.getByRole("button",{name:"Run Research Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Program Relationships",exact:true}).click();
  await page.getByLabel("Relationship function").selectOption("run");
  const state=page.getByRole("region",{name:"Global values after successful return"});
  await expect(state).toContainText("total equals 9.");
  await page.getByText("run → forward",{exact:true}).click();
  await expect(page.getByText("After a successful call, total equals 7.",{exact:true})).toBeVisible();
});
