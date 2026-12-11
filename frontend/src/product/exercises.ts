import type { ExampleCase } from "./Intention";

export type Exercise = {
  id:string; chapter:string; title:string; task:string; source:string;
  check:"compile"|"ast"|"cfg"|"ambiguity"|"repair"|"observation";
  options?:string[]; answer?:string; hints:[string,string]; explanation:string;
  entry?:string; cases?:ExampleCase[]; challenge?:boolean;
};
const addition = "int sum(int a,int b){return a-b;}";
const additionCases = [{args:[5,3],expected_return:8},{args:[2,7],expected_return:9}];
export const exercises: Exercise[] = [
  {id:"lexical",chapter:"Foundations",title:"Identify a lexical error",task:"Remove the unrecognized character, keeping the returned number.",
    source:"int f(){return 4@;}",check:"compile",hints:["The number itself is valid.","Look between the number and the semicolon."],
    explanation:"The lexer cannot tokenize @ in Mini-C. Without it, return 4; has a keyword, an integer token and a semicolon."},
  {id:"syntax-tree",chapter:"Compiler analysis",title:"Explore a syntax tree",task:"Identify the expression evaluated by the return statement.",
    source:"int f(int x){return x+2;}",check:"ast",options:["VariableDeclaration","BinaryExpression","FunctionCall"],answer:"BinaryExpression",
    hints:["Identify the operator in the return expression.","The operator combines two operands."],
    explanation:"A BinaryExpression combines the identifier x and the literal 2. Its parent is a ReturnStatement."},
  {id:"semantic",chapter:"Compiler analysis",title:"Repair a semantic error",task:"Give the Boolean function a valid Boolean result.",
    source:"bool f(){return 1;}",check:"compile",hints:["Parsing and typing are distinct.","Replace 1 with true or false."],
    explanation:"Mini-C does not silently convert an integer return expression to bool. A Boolean literal matches the declared result type."},
  {id:"control-flow",chapter:"Program analysis",title:"Predict control flow",task:"How many outgoing CFG edges leave the conditional?",
    source:"int f(int x){if(x>0)return x;return 0;}",check:"cfg",options:["0","1","2"],answer:"2",
    hints:["The condition is not a compile-time constant.","Consider both a positive and a nonpositive input."],
    explanation:"The true edge enters the first return. The false edge skips it and reaches the second return."},
  {id:"loop-boundary",chapter:"Program analysis",title:"Correct a loop boundary",task:"Edit the bound so the loop sums exactly three cells.",
    source:"int f(){int a[3];a[0]=2;a[1]=4;a[2]=8;int s=0;for(int i=0;i<=3;i++){s+=a[i];}return s;}",
    check:"repair",entry:"f",cases:[{args:[],expected_return:14}],challenge:true,
    hints:["Indices start at zero.","An exclusive upper bound stops before the invalid fourth cell."],
    explanation:"The valid logical and physical indices are 0, 1 and 2. The bound i < 3 visits each exactly once."},
  {id:"ambiguity",chapter:"Intention detection",title:"Recognize ambiguous intention",task:"What evidence could tell you if this function should add instead of subtract?",
    source:"int f(int a,int b){return a-b;}",check:"ambiguity",
    options:["The function name","An expected output for (5, 3)","A successful compilation"],answer:"An expected output for (5, 3)",
    hints:["Both interpretations type-check.","For (5, 3), the two operators produce different values."],
    explanation:"A discriminating input with an authored expected output provides evidence that a name or valid syntax cannot provide."},
  {id:"logical-repair",chapter:"Verification and repair",title:"Repair an arithmetic choice",task:"Edit the return expression to match the supplied sums.",
    source:addition,check:"repair",entry:"sum",cases:additionCases,challenge:true,
    hints:["Compare the observed operation with the expected examples.","The first case needs 8 from 5 and 3."],
    explanation:"Changing subtraction to addition matches these two supplied examples. Finite examples establish behavior only on their tested inputs."},
  {id:"observed",chapter:"Verification and repair",title:"Compare expected and observed results",task:"Predict the worker's original observation for (5, 3) with expected return 8.",
    source:addition,check:"observation",entry:"sum",cases:[additionCases[0]],options:["2","5","8"],answer:"2",
    hints:["Read the existing operator first.","The expected value is the user's requirement, not the computation."],
    explanation:"Subtraction produces 2. Expected 8 is an authored requirement. The restricted worker can verify this particular mismatch."},
];
