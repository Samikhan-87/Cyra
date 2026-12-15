import { parseGrammarText } from './grammarModel';
import type { Grammar } from './types';

export const GRAMMAR_PRESETS: Grammar[] = [
  parseGrammarText(
    `Program -> module id { StmtList }
StmtList -> Stmt StmtList | ε
Stmt -> DeclStmt | GuardStmt | WhileStmt | ForStmt | ExprStmt | Block
Block -> { StmtList }
DeclStmt -> define Type id DeclTail
DeclTail -> ( ParamListOpt ) Block | VarInit ;
VarInit -> = Expr | ε
Type -> num | dec | text | bool
ParamListOpt -> ParamList | ε
ParamList -> Type id ParamTail
ParamTail -> , Type id ParamTail | ε
GuardStmt -> guard ( Expr ) Block FallbackOpt
FallbackOpt -> fallback Block | ε
WhileStmt -> while ( Expr ) Block
ForStmt -> for ( ForInit ExprOpt ; ExprOpt ) Block
ForInit -> DeclStmt | Expr ; | ;
ExprOpt -> Expr | ε
ExprStmt -> Expr ;
Expr -> OrExpr AssignTail
AssignTail -> = Expr | += Expr | -= Expr | *= Expr | /= Expr | ε
OrExpr -> AndExpr OrTail
OrTail -> || AndExpr OrTail | ε
AndExpr -> RelExpr AndTail
AndTail -> && RelExpr AndTail | ε
RelExpr -> AddExpr RelTail
RelTail -> == AddExpr | != AddExpr | < AddExpr | <= AddExpr | > AddExpr | >= AddExpr | ε
AddExpr -> MulExpr AddTail
AddTail -> + MulExpr AddTail | - MulExpr AddTail | ε
MulExpr -> UnaryExpr MulTail
MulTail -> * UnaryExpr MulTail | / UnaryExpr MulTail | % UnaryExpr MulTail | ε
UnaryExpr -> ! UnaryExpr | - UnaryExpr | Primary PostTail
PostTail -> ++ | -- | ( ArgListOpt ) | ε
Primary -> id | int | dec_lit | str | char_lit | true | false | ( Expr )
ArgListOpt -> Expr ArgTail | ε
ArgTail -> , Expr ArgTail | ε`,
    'Program',
    'cyra-default',
    'CYRA Language Grammar (LL(1) & LR)',
    'Full CYRA grammar covering modules, define declarations, types, guard/fallback, while/for loops, functions, and expressions.'
  ),
  parseGrammarText(
    `E -> T E'
E' -> + T E' | - T E' | ε
T -> F T'
T' -> * F T' | / F T' | ε
F -> ( E ) | id | int`,
    'E',
    'cyra-expr-ll1',
    'Arithmetic Expressions (LL(1) / LR)',
    'Classic right-factored arithmetic expression grammar ideal for comparing all Top-Down and Bottom-Up parsers.'
  ),
  parseGrammarText(
    `E -> E + T | E - T | T
T -> T * F | T / F | F
F -> ( E ) | id | int`,
    'E',
    'operator-expr',
    'Operator Precedence Expressions',
    'Valid operator grammar (no ε-productions, no adjacent non-terminals) for Operator Precedence & LR parsers.'
  ),
  parseGrammarText(
    `S -> ( L ) | id
L -> L , S | S`,
    'S',
    'lr0-pure',
    'Pure LR(0) List Grammar',
    'Conflict-free LR(0) grammar (Dragon Book nested lists) accepted cleanly by LR(0), SLR(1), CLR(1), and LALR(1).'
  ),
  parseGrammarText(
    `S -> C C
C -> c C | d`,
    'S',
    'clr-vs-lalr',
    'CLR(1) vs LALR(1) Benchmark',
    'Dragon Book Example 4.54: produces 10 CLR(1) states that merge cleanly into 7 LALR(1) states.'
  ),
  parseGrammarText(
    `S -> L = R | R
L -> * R | id
R -> L`,
    'S',
    'slr-conflict-clr-ok',
    'SLR(1) Conflict vs CLR(1) / LALR(1)',
    'Dragon Book Example 4.49: exhibits a Shift/Reduce conflict in SLR(1) that CLR(1) and LALR(1) resolve cleanly.'
  ),
  parseGrammarText(
    `E -> E + T | T
T -> id | id ( E )`,
    'E',
    'left-recursive-demo',
    'Left-Recursive & Common Prefix Demo',
    'Demonstrates immediate left recursion (E -> E + T) and common prefix (T -> id | id ( E )) for the Grammar Transformer.'
  ),
  parseGrammarText(
    `E -> E + E | E * E | ( E ) | id | int`,
    'E',
    'ambiguous-expr',
    'Ambiguous Expression Grammar',
    'Demonstrates LL(1) conflicts and LR Shift/Reduce conflicts caused by operator ambiguity.'
  ),
];
