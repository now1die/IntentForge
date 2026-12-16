"""Authored Mini-C development/selection fixtures, never an independent cohort."""
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Case:
    family: str
    partition: str
    before: str
    reference: str
    supplied: tuple[tuple, ...]
    held: tuple[tuple, ...]
    entry: str = "f"


def fixture(family, partition, reference, old, new, supplied, held):
    if reference.count(new) != 1:
        raise ValueError(f"{family} has an ambiguous authored mutation target")
    return Case(family, partition, reference.replace(new, old, 1), reference, tuple(supplied), tuple(held))


DEV = "development"
SEL = "selection"
CASES = (
    fixture("exclusive-prefix", DEV, "int f(int n){int s=0;for(int i=0;i<n;i++){s+=i;}return s;}",
            "<=", "<", ((3,), (4,)), ((0,), (1,), (2,), (7,))),
    fixture("state-seed-plus-boundary", DEV, "int f(int n){int s=0;for(int i=0;i<n;i++){s+=2;}return s;}",
            "s=1;for(int i=0;i<=n", "s=0;for(int i=0;i<n", ((2,), (3,)), ((0,), (1,), (6,))),
    fixture("monotone-product", DEV, "int f(int n){int s=1;for(int i=0;i<n;i++){s*=2;}return s;}",
            "+=", "*=", ((2,), (4,)), ((0,), (1,), (5,))),
    fixture("final-cell", DEV, "int f(int x){int a[3];a[0]=x+1;a[2]=x-1;return a[2];}",
            "return a[1]", "return a[2]", ((2,), (5,)), ((0,), (-7,), (12,))),
    fixture("threshold-return", DEV, "int f(int n){if(n<=0)return 1;return 2;}",
            "<", "<=", ((-2,), (0,), (3,)), ((-8,), (1,), (15,))),
    fixture("scalar-tail-descent", DEV, "int f(int n,int a){if(n<=0)return a;return f(n-1,a);}",
            "n+1", "n-1", ((2, 4), (3, -2)), ((0, 1), (5, 16), (-2, 7))),
    fixture("binary-offset", DEV, "int f(int n){return n+2;}", "-", "+", ((3,), (-2,)), ((1,), (8,), (-9,))),
    fixture("initialization-conditional", DEV, "int f(int n){int a=1;if(n>4)a+=n;return a;}",
            "a=0", "a=1", ((2,), (7,)), ((-2,), (4,), (13,))),
    fixture("different-formals", DEV, "int h(int a,int b){return a-b;}int f(int a,int b){return h(a,b);}",
            "h(b,a)", "h(a,b)", ((4, 2), (1, 6)), ((0, 3), (5, 5), (-2, 3))),
    fixture("compound-predicate", DEV, "bool f(int n){if(n>=0)return n==0;return false;}",
            "n>0", "n>=0", ((0,), (2,)), ((-1,), (1,), (10,))),
    fixture("checked-constant", DEV, "int f(int x){int n=x+2;return n*2;}",
            "n*3", "n*2", ((0,), (5,)), ((-2,), (-4,), (13,))),
    fixture("ambiguous-pure-binary", DEV, "int f(int x,int y){return x-y;}",
            "+", "-", ((0,0),(-2,2)), ((3,3),(1,4),(-5,-1))),
    fixture("ambiguous-boundary-or-seed", DEV, "int f(int n){int count=0;for(int k=0;k<n;k++){count+=1;}return count;}",
            "k<=n", "k<n", ((3,),(4,)), ((-1,),(0,),(2,),(7,))),
    fixture("ambiguous-initialized-endpoints", DEV, "int f(int n){int v[5];v[0]=n;v[4]=0;v[4]+=n*n;return v[0];}",
            "return v[1]", "return v[0]", ((0,),(1,)), ((-1,),(2,),(4,))),
    fixture("ambiguous-result-after-binding", SEL, "int f(int x,int y){int a=x;int b=y;return a-b;}",
            "return a+b", "return a-b", ((0,0),(-2,2)), ((3,3),(1,4),(-5,-1))),
    fixture("projected-remainder", SEL, "int f(int x,int y){if(y>0)return x%y;return x;}",
            "x/y", "x%y", ((4, 3), (1, 0)), ((-4, 3), (15, 2), (8, -2))),
    fixture("dead-band", SEL, "int f(int x,int y){if(x<y)return x;return y;}",
            "x<=y", "x<y", ((2, 3), (4, 2)), ((0, 0), (-1, 2), (8, 2))),
    fixture("countdown-literal-base", SEL, "int f(int n){if(n<0)return 9;return f(n-2);}",
            "n+2", "n-2", ((1,), (3,)), ((-1,), (2,), (6,))),
    fixture("dependent-factor", SEL, "int h(int a){return a*2;}int f(int n){return h(n)+3;}",
            "h(n)+2", "h(n)+3", ((1,), (3,)), ((-1,), (0,), (10,))),
    fixture("stage-overwrite", SEL, "int f(int x){int a[4];a[1]=x;a[3]=x;a[1]=a[1]+1;return a[3];}",
            "return a[2]", "return a[3]", ((1,), (2,)), ((0,), (-1,), (11,))),
    fixture("three-argument-return", SEL, "int h(int a,int b,int c){return a+b+c;}int f(int a,int b){return h(a,b,2);}",
            "h(a,b,1)", "h(a,b,2)", ((1, 1), (2, 1)), ((0, 0), (-1, 3), (8, 9))),
    fixture("global-store", SEL, "int g;int f(int n){g=n-1;return g;}",
            "g=n+1", "g=n-1", ((1,), (2,)), ((0,), (8,))),
)
