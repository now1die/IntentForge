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
