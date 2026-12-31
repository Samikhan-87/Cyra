import type { Diagnostic } from '../diagnostics/Diagnostic';
import type { Token } from '../lexer/Token';
import type { TokenType } from '../lexer/TokenTypes';

export type ParserCategory = 'top-down' | 'bottom-up';

export type ParserId =
  | 'recursive-descent'
  | 'predictive'
  | 'll1'
  | 'lr0'
  | 'slr1'
  | 'clr1'
  | 'lalr1'
  | 'operator-precedence';

export interface ParserDescriptor {
  id: ParserId;
  name: string;
  shortName: string;
  category: ParserCategory;
  description: string;
  diagramType: string;
}

export const PARSER_DESCRIPTORS: ParserDescriptor[] = [
  {
    id: 'recursive-descent',
    name: 'Recursive Descent Parser',
    shortName: 'Recursive Descent',
    category: 'top-down',
    description: 'Top-down parser using recursive functions per non-terminal with call-stack tracking.',
    diagramType: 'Recursive Function Control-Flow Diagram',
  },
  {
    id: 'predictive',
    name: 'Non-Recursive Predictive Parser',
    shortName: 'Non-Recursive Predictive',
    category: 'top-down',
    description: 'Explicit stack-driven top-down predictive parser guided by LL(1) table.',
    diagramType: 'Predictive Stack-Machine Control-Flow Diagram',
  },
  {
    id: 'll1',
    name: 'LL(1) Parser',
    shortName: 'LL(1)',
    category: 'top-down',
    description: 'Table-driven top-down parser using FIRST, FOLLOW, nullable analysis & conflict detection.',
    diagramType: 'LL(1) FIRST/FOLLOW Decision Control-Flow Graph',
  },
  {
    id: 'lr0',
    name: 'LR(0) Parser',
    shortName: 'LR(0)',
    category: 'bottom-up',
    description: 'Canonical LR(0) item-set shift/reduce parser without lookahead filtering.',
    diagramType: 'Canonical LR(0) Item-Set DFA',
  },
  {
    id: 'slr1',
    name: 'SLR(1) Parser',
    shortName: 'SLR(1)',
    category: 'bottom-up',
    description: 'Simple LR(1) parser using LR(0) states and FOLLOW sets to filter reductions.',
    diagramType: 'SLR(1) LR(0) Automaton with FOLLOW Reductions',
  },
  {
    id: 'clr1',
    name: 'CLR(1) / Canonical LR(1) Parser',
    shortName: 'CLR(1)',
    category: 'bottom-up',
    description: 'Full canonical LR(1) parser tracking exact 1-token lookaheads inside every item.',
    diagramType: 'Canonical LR(1) Item-Set DFA',
  },
  {
    id: 'lalr1',
    name: 'LALR(1) Parser',
    shortName: 'LALR(1)',
    category: 'bottom-up',
    description: 'Look-Ahead LR(1) parser merging CLR(1) states that share identical LR(0) cores.',
    diagramType: 'Merged LALR(1) State Automaton',
  },
  {
    id: 'operator-precedence',
    name: 'Operator Precedence Parser',
    shortName: 'Operator Precedence',
    category: 'bottom-up',
    description: 'Shift/reduce parser driven by FIRSTVT, LASTVT, and ⋖ / ≐ / ⋗ precedence relations.',
    diagramType: 'Precedence Relation Graph & Shift/Reduce State Machine',
  },
];

export interface Production {
  id: number;
  lhs: string;
  rhs: string[]; // ['ε'] represents epsilon
}

export interface Grammar {
  id: string;
  name: string;
  description: string;
  startSymbol: string;
  nonTerminals: string[];
  terminals: string[];
  productions: Production[];
}

export interface GrammarValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  hasLeftRecursion: boolean;
  leftRecursiveNonTerminals: string[];
  hasCommonPrefix: boolean;
  commonPrefixNonTerminals: string[];
  hasEpsilon: boolean;
  unreachableNonTerminals: string[];
  isOperatorGrammar: boolean;
  operatorGrammarIssues: string[];
}

export interface FirstFollowResult {
  nullable: Record<string, boolean>;
  first: Record<string, string[]>;
  follow: Record<string, string[]>;
}

export interface GrammarTransformLog {
  kind: 'left-recursion-elimination' | 'left-factoring';
  nonTerminal: string;
  before: string[];
  after: string[];
  explanation: string;
}

export interface GrammarConflict {
  type: 'FIRST/FIRST' | 'FIRST/FOLLOW' | 'SHIFT/REDUCE' | 'REDUCE/REDUCE' | 'PRECEDENCE';
  row: string;
  col: string;
  entries: string[];
  description: string;
}

export interface MappedInputToken {
  index: number;
  terminal: string;
  lexeme: string;
  tokenType: TokenType | 'EOF';
  line: number;
  column: number;
}

export interface ParseTreeNode {
  id: string;
  symbol: string;
  kind: 'non-terminal' | 'terminal' | 'epsilon';
  lexeme?: string;
  productionId?: number;
  line?: number;
  column?: number;
  children: ParseTreeNode[];
}

export interface ParseStep {
  step: number;
  stack: string[];
  remainingInput: string[];
  action: string;
  production?: string;
  gotoState?: string;
  relation?: string;
  currentFunction?: string;
  currentToken?: string;
  callStack?: string[];
  activeStateId?: string;
  activeEdgeId?: string;
  activeTableCell?: { row: string; col: string };
  activeTreeNodeId?: string;
  parseTreeSnapshot?: ParseTreeNode | null;
  explanation: string;
  isError?: boolean;
  isAccept?: boolean;
}

export interface ParsingTableData {
  kind: 'll1' | 'lr' | 'operator-precedence';
  rowHeaders: string[];
  actionCols: string[];
  gotoCols: string[];
  cells: Record<string, Record<string, string[]>>;
  conflicts: GrammarConflict[];
}

export interface LRItem {
  prodId: number;
  lhs: string;
  rhs: string[];
  dot: number;
  lookaheads?: string[];
  isKernel: boolean;
}

export interface AutomatonState {
  id: string;
  index: number;
  label: string;
  items: LRItem[];
  isAccept?: boolean;
  isStart?: boolean;
  isMerged?: boolean;
  mergedFrom?: string[];
}

export interface AutomatonTransition {
  id: string;
  from: string;
  to: string;
  symbol: string;
  kind: 'shift' | 'goto' | 'control';
}

export interface LALRMergeInfo {
  lalrStateId: string;
  clrStateIds: string[];
  coreSignature: string;
  combinedLookaheads: string[];
  reason: string;
}

export interface AutomatonData {
  states: AutomatonState[];
  transitions: AutomatonTransition[];
  dot: string;
  secondaryDot?: string;
  secondaryLabel?: string;
  lalrMerges?: LALRMergeInfo[];
  truncated?: boolean;
}

export interface OperatorPrecedenceData {
  firstVT: Record<string, string[]>;
  lastVT: Record<string, string[]>;
  relations: Record<string, Record<string, string[]>>;
  isValidOperatorGrammar: boolean;
  issues: string[];
}

export interface SyntaxErrorDetail {
  id: string;
  errorType: string;
  line: number;
  column: number;
  tokenPosition: number;
  unexpectedToken: string;
  expectedTokens: string[];
  production?: string;
  explanation: string;
  suggestion: string;
  recovered?: boolean;
}

export interface ConflictResolutionEvent {
  step: number;
  stateId: string;
  lookahead: string;
  conflictType: 'SHIFT/REDUCE' | 'REDUCE/REDUCE';
  candidates: string[];
  chosen: string;
  rule: 'shift-over-reduce' | 'first-production';
}

export interface OperatorExpressionCheck {
  line: number;
  source: string;
  accepted: boolean;
  error?: string;
}

export interface ExpressionOnlyModeInfo {
  active: boolean;
  reason: string;
  grammarName: string;
  extractedExpressions: OperatorExpressionCheck[];
  activeExpression?: string;
}

export interface ParserExecutionResult {
  parserId: ParserId;
  parserName: string;
  category: ParserCategory;
  accepted: boolean;
  compatible: boolean;
  compatibilityNotes: string[];
  inputTokens: MappedInputToken[];
  lexerTokens?: Token[];
  validation: GrammarValidationResult;
  firstFollow: FirstFollowResult;
  operatorPrecedence?: OperatorPrecedenceData;
  expressionOnlyMode?: ExpressionOnlyModeInfo;
  parsingTable: ParsingTableData;
  automaton: AutomatonData;
  steps: ParseStep[];
  parseTree: ParseTreeNode | null;
  parseTreeDot: string;
  errors: SyntaxErrorDetail[];
  lexicalErrors: Diagnostic[];
  conflictResolutions?: ConflictResolutionEvent[];
  conflictResolutionSummary?: string;
  durationMs: number;
}
