import type { LexerResult } from './Lexer';

export interface DFAStateInfo {
  id: string;
  label: string;
  description: string;
  isStart?: boolean;
  isAccepting?: boolean;
  isError?: boolean;
}

export interface DFATransitionRule {
  id: string;
  from: string;
  to: string;
  label: string;
  action: string;
}

export interface DFATraceStep {
  step: number;
  fromState: string;
  input: string;
  toState: string;
  action: string;
  lexeme: string;
  tokenType: string;
  line: number;
  column: number;
  isError?: boolean;
}

export const CYRA_DFA_STATES: DFAStateInfo[] = [
  { id: 'q0', label: 'q0\nStart', description: 'Initial start state awaiting next character', isStart: true },
  { id: 'q1', label: 'q1\nIdent/KW', description: 'Identifier, reserved keyword, data type, or boolean literal', isAccepting: true },
  { id: 'q2', label: 'q2\nInteger', description: 'Integer constant [0-9]+', isAccepting: true },
  { id: 'q2_dot', label: 'q2.\nDot', description: 'Decimal point seen after integer digits' },
  { id: 'q3', label: 'q3\nDecimal', description: 'Floating-point decimal constant [0-9]+.[0-9]+', isAccepting: true },
  { id: 'q4_open', label: 'q4_\nStrBody', description: 'Inside double-quoted string literal' },
  { id: 'q4_esc', label: 'q4\\\nStrEsc', description: 'Escape sequence inside string literal' },
  { id: 'q4', label: 'q4\nString', description: 'Closed string literal "..."', isAccepting: true },
  { id: 'q5_open', label: 'q5_\nChrStart', description: 'Opening single-quoted character literal' },
  { id: 'q5_esc', label: 'q5\\\nChrEsc', description: 'Escape sequence inside character literal' },
  { id: 'q5_char', label: 'q5c\nChrBody', description: 'Character read, awaiting closing quote' },
  { id: 'q5', label: 'q5\nChar', description: "Closed character literal '.'", isAccepting: true },
  { id: 'q6', label: 'q6\nOperator', description: 'Cyber word operators (boost, drain, amp, match, and...) and = assignment', isAccepting: true },
  { id: 'q_slash', label: 'q/\nSlash', description: 'Leading / seen, expecting / or * to start a comment' },
  { id: 'q7', label: 'q7\nDelimiter', description: 'Delimiter ( ) { } [ ] ; , .', isAccepting: true },
  { id: 'q8', label: 'q8\nSpace', description: 'Whitespace (space, tab, newline)', isAccepting: true },
  { id: 'q9', label: 'q9\nLineCmt', description: 'Single-line comment // ...', isAccepting: true },
  { id: 'q10', label: 'q10\nBlkCmt', description: 'Multi-line comment /* ...' },
  { id: 'q11', label: 'q11\nBlkEnd*', description: 'Asterisk seen inside block comment' },
  { id: 'q12', label: 'q12\nBlkDone', description: 'Closed multi-line comment */', isAccepting: true },
  { id: 'qERR', label: 'qERR\nError', description: 'Invalid character or malformed token', isError: true },
];

export const CYRA_DFA_TRANSITIONS: DFATransitionRule[] = [
  // Identifiers
  { id: 'q0->q1', from: 'q0', to: 'q1', label: '[a-zA-Z_]', action: 'Begin identifier/keyword' },
  { id: 'q1->q1', from: 'q1', to: 'q1', label: '[a-zA-Z0-9_]', action: 'Continue identifier' },

  // Numbers
  { id: 'q0->q2', from: 'q0', to: 'q2', label: '[0-9]', action: 'Begin integer literal' },
  { id: 'q2->q2', from: 'q2', to: 'q2', label: '[0-9]', action: 'Continue integer digits' },
  { id: 'q2->qERR', from: 'q2', to: 'qERR', label: '[a-zA-Z_]', action: 'Invalid digit-prefixed identifier' },
  { id: 'q2->q2_dot', from: 'q2', to: 'q2_dot', label: '.', action: 'Decimal separator' },
  { id: 'q2_dot->q3', from: 'q2_dot', to: 'q3', label: '[0-9]', action: 'Begin fractional digits' },
  { id: 'q3->q3', from: 'q3', to: 'q3', label: '[0-9]', action: 'Continue fractional digits' },
  { id: 'q2_dot->qERR', from: 'q2_dot', to: 'qERR', label: '[^0-9]', action: 'Malformed decimal' },
  { id: 'q3->qERR', from: 'q3', to: 'qERR', label: '.', action: 'Multiple decimal points' },

  // Strings
  { id: 'q0->q4_open', from: 'q0', to: 'q4_open', label: '"', action: 'Open string literal' },
  { id: 'q4_open->q4_open', from: 'q4_open', to: 'q4_open', label: '[^"\\\\\\n]', action: 'Read string char' },
  { id: 'q4_open->q4_esc', from: 'q4_open', to: 'q4_esc', label: '\\\\', action: 'String escape' },
  { id: 'q4_esc->q4_open', from: 'q4_esc', to: 'q4_open', label: 'any', action: 'Consume escaped char' },
  { id: 'q4_open->q4', from: 'q4_open', to: 'q4', label: '"', action: 'Close string literal' },
  { id: 'q4_open->qERR', from: 'q4_open', to: 'qERR', label: 'EOF/\\n', action: 'Unterminated string' },

  // Chars
  { id: 'q0->q5_open', from: 'q0', to: 'q5_open', label: "'", action: 'Open char literal' },
  { id: 'q5_open->q5_esc', from: 'q5_open', to: 'q5_esc', label: '\\\\', action: 'Char escape' },
  { id: 'q5_open->q5_char', from: 'q5_open', to: 'q5_char', label: "[^'\\\\\\n]", action: 'Read char' },
  { id: 'q5_esc->q5_char', from: 'q5_esc', to: 'q5_char', label: 'any', action: 'Consume escaped char' },
  { id: 'q5_char->q5', from: 'q5_char', to: 'q5', label: "'", action: 'Close char literal' },
  { id: 'q5_open->qERR', from: 'q5_open', to: 'qERR', label: "'/EOF", action: 'Empty/unterminated char' },
  { id: 'q5_char->qERR', from: 'q5_char', to: 'qERR', label: "[^']", action: 'Multi-char/unterminated' },

  // Operators & Comments (Pure Cyber-CYRA)
  { id: 'q0->q6', from: 'q0', to: 'q6', label: '=', action: 'Accept assignment =' },
  { id: 'q1->q6', from: 'q1', to: 'q6', label: 'boost/match/and/bump...', action: 'Classify Cyber word operator' },
  { id: 'q0->q_slash', from: 'q0', to: 'q_slash', label: '/', action: 'Check comment start' },
  { id: 'q_slash->qERR', from: 'q_slash', to: 'qERR', label: '[^/*]', action: "Legacy '/' rejected (use split)" },

  // Comments from /
  { id: 'q_slash->q9', from: 'q_slash', to: 'q9', label: '/', action: 'Enter line comment //' },
  { id: 'q9->q9', from: 'q9', to: 'q9', label: '[^\\n]', action: 'Skip comment char' },
  { id: 'q_slash->q10', from: 'q_slash', to: 'q10', label: '*', action: 'Enter block comment /*' },
  { id: 'q10->q10', from: 'q10', to: 'q10', label: '[^*]', action: 'Skip block comment' },
  { id: 'q10->q11', from: 'q10', to: 'q11', label: '*', action: 'Potential block end' },
  { id: 'q11->q11', from: 'q11', to: 'q11', label: '*', action: 'Stay in block end' },
  { id: 'q11->q10', from: 'q11', to: 'q10', label: '[^*/]', action: 'Return to block comment' },
  { id: 'q11->q12', from: 'q11', to: 'q12', label: '/', action: 'Close block comment' },
  { id: 'q10->qERR', from: 'q10', to: 'qERR', label: 'EOF', action: 'Unterminated block comment' },
  { id: 'q11->qERR', from: 'q11', to: 'qERR', label: 'EOF', action: 'Unterminated block comment' },

  // Delimiters & Whitespace & Error
  { id: 'q0->q7', from: 'q0', to: 'q7', label: '( ) { } [ ] ; , .', action: 'Accept delimiter' },
  { id: 'q0->q8', from: 'q0', to: 'q8', label: '[ \\t\\r\\n]', action: 'Skip whitespace' },
  { id: 'q8->q8', from: 'q8', to: 'q8', label: '[ \\t\\r\\n]', action: 'Continue whitespace' },
  { id: 'q0->qERR', from: 'q0', to: 'qERR', label: 'other', action: 'Unrecognized symbol' },
];

export type DFAScopeId =
  | 'execution'
  | 'ident'
  | 'numbers'
  | 'strings'
  | 'chars'
  | 'operators'
  | 'comments'
  | 'delimiters'
  | 'errors'
  | 'complete';

export interface LexicalDFAView {
  id: DFAScopeId;
  label: string;
  description: string;
  states?: string[];
}

export const LEXICAL_DFA_VIEWS: LexicalDFAView[] = [
  {
    id: 'execution',
    label: 'Program Execution Path (Current Code)',
    description: 'States and transitions actually traversed by the current CYRA source code.',
  },
  {
    id: 'ident',
    label: '01. Identifiers & Keywords (q0 → q1)',
    description: 'Recognizes reserved words, data types, booleans, and user identifiers.',
    states: ['q0', 'q1'],
  },
  {
    id: 'numbers',
    label: '02. Integers & Decimals (q0 → q2 → q3)',
    description: 'Recognizes integer constants, decimal constants, and malformed number errors.',
    states: ['q0', 'q2', 'q2_dot', 'q3', 'qERR'],
  },
  {
    id: 'strings',
    label: '03. String Literals (q0 → q4)',
    description: 'Handles opening/closing quotes, escape sequences (\\), and unterminated strings.',
    states: ['q0', 'q4_open', 'q4_esc', 'q4', 'qERR'],
  },
  {
    id: 'chars',
    label: '04. Character Literals (q0 → q5)',
    description: 'Handles single-character literals, escapes, and empty/unterminated char errors.',
    states: ['q0', 'q5_open', 'q5_esc', 'q5_char', 'q5', 'qERR'],
  },
  {
    id: 'operators',
    label: '05. Operators (=, boost, match, and, bump)',
    description: 'Recognizes assignment = and Cyber word operators (boost, drain, amp, split, match, and, bump...).',
    states: ['q0', 'q1', 'q6'],
  },
  {
    id: 'comments',
    label: '06. Comments (// and /* */)',
    description: 'Skips single-line // and block /* ... */ comments (with unterminated check).',
    states: ['q0', 'q_slash', 'q9', 'q10', 'q11', 'q12', 'qERR'],
  },
  {
    id: 'delimiters',
    label: '07. Delimiters & Whitespace (q7, q8)',
    description: 'Recognizes punctuation delimiters and skips whitespace characters.',
    states: ['q0', 'q7', 'q8'],
  },
  {
    id: 'errors',
    label: '08. Error Trap Transitions (qERR)',
    description: 'Shows all transitions leading into the rejection/error trap state qERR.',
    states: ['q0', 'q2', 'q2_dot', 'q3', 'q4_open', 'q5_open', 'q5_char', 'q_slash', 'q10', 'q11', 'qERR'],
  },
  {
    id: 'complete',
    label: 'Complete Full Lexical DFA (All 22 States)',
    description: 'Displays the entire deterministic finite automaton for the CYRA lexer.',
  },
];

export type LexicalDFAViewId =
  | 'execution'
  | 'complete'
  | 'program-errors'
  | DFAScopeId
  | `state:${string}`
  | `token:${number}`
  | `step:${number}`;

export interface DynamicDFAView {
  id: LexicalDFAViewId;
  label: string;
  shortLabel: string;
  subtitle: string;
  badge: string;
  description: string;
  focusStateId?: string;
  lexemes?: string[];
}

export interface ProgramDFAState {
  id: string;
  isStart?: boolean;
  isAccepting?: boolean;
  isError?: boolean;
  tokenType?: string;
  acceptedLexeme?: string;
  errorCode?: string;
  errorReason?: string;
  errorMessage?: string;
  errorSuggestion?: string;
  line?: number;
  column?: number;
}

export interface ProgramDFATransition {
  id: string;
  from: string;
  to: string;
  label: string;
  action: string;
  isError?: boolean;
  errorReason?: string;
}

export interface ProgramDFAStep {
  step: number;
  from: string;
  to: string;
  edgeId: string;
  inputLabel: string;
  lexeme: string;
  tokenType: string;
  line: number;
  column: number;
  isAcceptStep: boolean;
  isError: boolean;
  errorCode?: string;
  errorReason?: string;
  errorMessage?: string;
  errorSuggestion?: string;
  action: string;
  visibleStateIds: string[];
  visibleEdgeIds: string[];
}

export interface ProgramDFATokenChain {
  index: number;
  lexeme: string;
  tokenType: string;
  stateIds: string[];
  edgeIds: string[];
  acceptStateId: string;
  isError?: boolean;
  errorReason?: string;
}

export interface ProgramTokenDFA {
  states: ProgramDFAState[];
  transitions: ProgramDFATransition[];
  chains: ProgramDFATokenChain[];
  progressiveSteps: ProgramDFAStep[];
  haltedErrorStepIndex: number | null;
}

export function extractStateLexemes(
  lexer: Pick<LexerResult, 'tokens' | 'errors' | 'dfaTrace'> | null
): Record<string, string[]> {
  const result: Record<string, Set<string>> = {};
  if (!lexer) return {};

  const addLex = (stateId: string | undefined, lexeme: string | undefined) => {
    if (!stateId || !lexeme) return;
    if (!result[stateId]) result[stateId] = new Set<string>();
    result[stateId].add(lexeme);
  };

  for (const tok of lexer.tokens) {
    addLex(tok.dfaState, tok.lexeme);
  }

  for (const err of lexer.errors) {
    addLex('qERR', err.lexeme);
  }

  for (const step of lexer.dfaTrace) {
    if (step.tokenType === 'COMMENT') {
      const compact =
        step.lexeme.length > 18 ? `${step.lexeme.slice(0, 15)}...` : step.lexeme;
      addLex(step.toState, compact);
    }
  }

  const out: Record<string, string[]> = {};
  for (const [key, set] of Object.entries(result)) {
    out[key] = Array.from(set);
  }
  return out;
}

function sanitizeLexeme(lexeme: string, maxLen = 12): string {
  const cleaned = lexeme.replace(/[\r\n\t]+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

function formatLexemePreview(lexemes?: string[]): string {
  if (!lexemes || lexemes.length === 0) return '';
  const shown = lexemes.slice(0, 3).map((l) => sanitizeLexeme(l, 12));
  const extra = lexemes.length > 3 ? ` +${lexemes.length - 3}` : '';
  return `\n[${shown.join(', ')}${extra}]`;
}

function getTokenCharLabels(
  lexeme: string,
  tokenType: string,
  errorCode?: string
): string[] {
  if (!lexeme) return [];
  if (tokenType === 'STRING') {
    if (lexeme.length <= 8) return Array.from(lexeme);
    const inner = lexeme.startsWith('"') && lexeme.endsWith('"') ? lexeme.slice(1, -1) : lexeme;
    return ['"', sanitizeLexeme(inner, 12), '"'];
  }
  if (tokenType === 'LEXICAL_ERROR') {
    if (errorCode === 'LEX002') {
      // Unterminated string: opening quote -> preview body -> explicit EOF/newline failure edge
      const body = lexeme.slice(1);
      const labels = ['"'];
      if (body.length > 0) {
        labels.push(sanitizeLexeme(body, 10));
      }
      labels.push('EOF/↵');
      return labels;
    }
    if (errorCode === 'LEX005') {
      const labels = ['/', '*'];
      const body = lexeme.slice(2);
      if (body.length > 0) labels.push(sanitizeLexeme(body, 10));
      labels.push('EOF');
      return labels;
    }
    if (errorCode === 'LEX003' && (!lexeme.endsWith("'") || lexeme.length === 1)) {
      const body = lexeme.slice(1);
      const labels = ["'"];
      if (body.length > 0) labels.push(sanitizeLexeme(body, 8));
      labels.push('EOF/↵');
      return labels;
    }
    if (lexeme.length <= 10) return Array.from(lexeme);
    return [sanitizeLexeme(lexeme, 10)];
  }
  return Array.from(lexeme);
}

function buildShortErrorReason(code: string, lexeme: string, suggestion?: string): string {
  const cleanLex = sanitizeLexeme(lexeme, 10);
  if (code === 'LEX001') {
    const match = suggestion?.match(/Use '([^']+)'/);
    if (match) return `Legacy '${cleanLex}' (use ${match[1]})`;
    return `Invalid symbol '${cleanLex}'`;
  }
  if (code === 'LEX002') return 'Unterminated string';
  if (code === 'LEX003') return 'Invalid char literal';
  if (code === 'LEX004') return 'Malformed number';
  if (code === 'LEX005') return 'Unterminated comment';
  return `Invalid token '${cleanLex}'`;
}

export function buildProgramTokenDFA(
  lexer: Pick<LexerResult, 'tokens' | 'errors' | 'dfaTrace' | 'summary'> | null
): ProgramTokenDFA {
  const startState: ProgramDFAState = { id: 'S0', isStart: true };
  if (!lexer) {
    return {
      states: [startState],
      transitions: [],
      chains: [],
      progressiveSteps: [],
      haltedErrorStepIndex: null,
    };
  }

  const states: ProgramDFAState[] = [startState];
  const stateMap = new Map<string, ProgramDFAState>([['S0', startState]]);
  const transitions: ProgramDFATransition[] = [];
  const transitionMap = new Map<string, ProgramDFATransition>();
  const delta = new Map<string, Map<string, string>>();
  const chains: ProgramDFATokenChain[] = [];
  const progressiveSteps: ProgramDFAStep[] = [];
  let haltedErrorStepIndex: number | null = null;
  let nextStateNum = 1;

  interface QueueItem {
    lexeme: string;
    tokenType: string;
    line: number;
    column: number;
    isError: boolean;
    errorCode?: string;
    errorReason?: string;
    errorMessage?: string;
    errorSuggestion?: string;
  }

  const rawItems: QueueItem[] = [];
  for (const tok of lexer.tokens) {
    rawItems.push({
      lexeme: tok.lexeme,
      tokenType: tok.type,
      line: tok.line,
      column: tok.column,
      isError: false,
    });
  }
  for (const err of lexer.errors) {
    const lex = err.lexeme ?? '?';
    rawItems.push({
      lexeme: lex,
      tokenType: 'LEXICAL_ERROR',
      line: err.line,
      column: err.column,
      isError: true,
      errorCode: err.code,
      errorReason: buildShortErrorReason(err.code, lex, err.suggestion),
      errorMessage: err.message,
      errorSuggestion: err.suggestion,
    });
  }

  // Sort by source position so the progressive trace follows actual left-to-right scanning order
  rawItems.sort((a, b) => (a.line !== b.line ? a.line - b.line : a.column - b.column));

  const seenEntries = new Set<string>();
  const items: QueueItem[] = [];
  for (const item of rawItems) {
    const key = `${item.tokenType}::${item.lexeme}`;
    if (!seenEntries.has(key)) {
      seenEntries.add(key);
      items.push(item);
    }
  }

  const cumStates = new Set<string>(['S0']);
  const cumEdges = new Set<string>();
  let traceHalted = false;

  for (const item of items) {
    const charLabels = getTokenCharLabels(item.lexeme, item.tokenType, item.errorCode);
    if (charLabels.length === 0) continue;

    let currentStateId = 'S0';
    const stateIds: string[] = ['S0'];
    const edgeIds: string[] = [];

    for (let i = 0; i < charLabels.length; i++) {
      const ch = charLabels[i];
      let outEdges = delta.get(currentStateId);
      if (!outEdges) {
        outEdges = new Map<string, string>();
        delta.set(currentStateId, outEdges);
      }

      let nextId = outEdges.get(ch);
      const isLast = i === charLabels.length - 1;
      const isFailingFinal = item.isError && isLast;

      if (!nextId) {
        nextId = `S${nextStateNum++}`;
        outEdges.set(ch, nextId);
        const newState: ProgramDFAState = { id: nextId };
        states.push(newState);
        stateMap.set(nextId, newState);

        const edgeId = `${currentStateId}->${nextId}`;
        const transition: ProgramDFATransition = {
          id: edgeId,
          from: currentStateId,
          to: nextId,
          label: ch === ' ' ? '␣' : ch,
          action: isFailingFinal
            ? `${item.errorCode ?? 'LEX'}: ${item.errorReason ?? 'Lexical error'} at ${nextId}`
            : isLast
              ? `Accept ${item.tokenType} "${sanitizeLexeme(item.lexeme, 16)}"`
              : `Read '${sanitizeLexeme(ch, 12)}' toward "${sanitizeLexeme(item.lexeme, 14)}"`,
          isError: isFailingFinal,
          errorReason: isFailingFinal ? item.errorReason : undefined,
        };
        transitions.push(transition);
        transitionMap.set(edgeId, transition);
      }

      const edgeId = `${currentStateId}->${nextId}`;
      const existingTransition = transitionMap.get(edgeId);
      const inputLabel = ch === ' ' ? '␣' : ch;

      if (!traceHalted) {
        cumStates.add(currentStateId);
        cumStates.add(nextId);
        cumEdges.add(edgeId);

        progressiveSteps.push({
          step: progressiveSteps.length + 1,
          from: currentStateId,
          to: nextId,
          edgeId,
          inputLabel,
          lexeme: item.lexeme,
          tokenType: item.tokenType,
          line: item.line,
          column: item.column,
          isAcceptStep: isLast && !item.isError,
          isError: isFailingFinal,
          errorCode: isFailingFinal ? item.errorCode : undefined,
          errorReason: isFailingFinal ? item.errorReason : undefined,
          errorMessage: isFailingFinal ? item.errorMessage : undefined,
          errorSuggestion: isFailingFinal ? item.errorSuggestion : undefined,
          action:
            existingTransition?.action ??
            (isFailingFinal
              ? `${item.errorCode ?? 'LEX'}: ${item.errorReason ?? 'Lexical error'}`
              : `Transition on '${inputLabel}'`),
          visibleStateIds: Array.from(cumStates),
          visibleEdgeIds: Array.from(cumEdges),
        });

        if (isFailingFinal) {
          haltedErrorStepIndex = progressiveSteps.length - 1;
          traceHalted = true;
        }
      }

      edgeIds.push(edgeId);
      stateIds.push(nextId);
      currentStateId = nextId;
    }

    const terminalState = stateMap.get(currentStateId)!;
    if (item.isError) {
      terminalState.isError = true;
      terminalState.errorCode = item.errorCode;
      terminalState.errorReason = item.errorReason;
      terminalState.errorMessage = item.errorMessage;
      terminalState.errorSuggestion = item.errorSuggestion;
      terminalState.line = item.line;
      terminalState.column = item.column;
    } else {
      terminalState.isAccepting = true;
    }
    terminalState.tokenType = item.tokenType;
    terminalState.acceptedLexeme = item.lexeme;

    chains.push({
      index: chains.length,
      lexeme: item.lexeme,
      tokenType: item.tokenType,
      stateIds,
      edgeIds,
      acceptStateId: currentStateId,
      isError: item.isError,
      errorReason: item.errorReason,
    });
  }

  return { states, transitions, chains, progressiveSteps, haltedErrorStepIndex };
}

function getTokenTypeColors(tokenType?: string, isError?: boolean): {
  fillcolor: string;
  color: string;
  fontcolor: string;
} {
  if (isError || tokenType === 'LEXICAL_ERROR') {
    return { fillcolor: '#7F1D1D', color: '#F87171', fontcolor: '#FFFFFF' };
  }
  switch (tokenType) {
    case 'KEYWORD':
    case 'DATA_TYPE':
      return { fillcolor: '#2E1065', color: '#A78BFA', fontcolor: '#F5F3FF' };
    case 'IDENTIFIER':
      return { fillcolor: '#0C4A6E', color: '#38BDF8', fontcolor: '#F0F9FF' };
    case 'INTEGER':
    case 'DECIMAL':
    case 'BOOLEAN':
      return { fillcolor: '#064E3B', color: '#34D399', fontcolor: '#ECFDF5' };
    case 'OPERATOR':
      return { fillcolor: '#164E63', color: '#22D3EE', fontcolor: '#ECFEFF' };
    case 'STRING':
    case 'CHAR':
      return { fillcolor: '#78350F', color: '#FBBF24', fontcolor: '#FFFBEB' };
    case 'DELIMITER':
      return { fillcolor: '#1E1B4B', color: '#818CF8', fontcolor: '#EEF2FF' };
    default:
      return { fillcolor: '#064E3B', color: '#34D399', fontcolor: '#ECFDF5' };
  }
}

export function generateProgressiveDFADot(
  programDFA: ProgramTokenDFA,
  stepIndex: number
): string {
  const steps = programDFA.progressiveSteps;
  if (steps.length === 0) {
    return [
      'digraph CYRA_PROGRESSIVE_DFA {',
      '  rankdir=LR;',
      '  bgcolor="transparent";',
      '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=13, style=filled, penwidth=2.4];',
      '  __start [shape=point, width=0.22, color="#A79BFF", fillcolor="#A79BFF"];',
      '  __start -> S0 [color="#A79BFF", penwidth=2.6];',
      '  S0 [shape=circle, label="S0\\nStart", fillcolor="#2A2266", color="#A79BFF", fontcolor="#FFFFFF"];',
      '}',
    ].join('\n');
  }

  const clamped = Math.max(0, Math.min(stepIndex, steps.length - 1));
  const currentStep = steps[clamped];
  const visibleStates = new Set<string>(currentStep.visibleStateIds);
  const visibleEdges = new Set<string>(currentStep.visibleEdgeIds);

  const lines: string[] = [
    'digraph CYRA_PROGRESSIVE_DFA {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.38";',
    '  nodesep="0.52";',
    '  ranksep="0.82";',
    '  splines=true;',
    '  dpi=110;',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=12.5, style=filled, penwidth=2.2, margin="0.18,0.12"];',
    '  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=11.5, arrowsize=0.9, penwidth=1.9];',
    '  __start [shape=point, width=0.22, color="#A79BFF", fillcolor="#A79BFF"];',
    '  __start -> S0 [color="#A79BFF", penwidth=2.6];',
  ];

  for (const state of programDFA.states) {
    if (!visibleStates.has(state.id)) continue;

    const isActiveNode = state.id === currentStep.to;
    let shape = state.isAccepting || state.isError ? 'doublecircle' : 'circle';
    let label = state.id;
    let fillcolor = '#111827';
    let color = '#475569';
    let fontcolor = '#CBD5E1';
    let penwidth = 1.9;
    let classAttr = '';
    let tooltip = `State ${state.id}`;

    if (state.isStart) {
      shape = 'circle';
      label = 'S0\nStart';
      fillcolor = '#1E1B4B';
      color = '#A79BFF';
      fontcolor = '#FFFFFF';
      penwidth = 2.6;
      tooltip = 'Initial start state S0';
    } else if (state.isError) {
      shape = 'doublecircle';
      fillcolor = '#7F1D1D';
      color = '#EF4444';
      fontcolor = '#FFFFFF';
      penwidth = isActiveNode ? 3.8 : 3.0;
      classAttr = ', class="dfa-node-error"';
      const errCode = state.errorCode ?? 'LEX';
      const errReason = state.errorReason ?? `Invalid '${sanitizeLexeme(state.acceptedLexeme ?? '', 10)}'`;
      label = `${state.id} (ERROR)\n${errCode}\n${errReason}`;
      tooltip = `${errCode}: ${state.errorMessage ?? errReason}`;
    } else if (isActiveNode) {
      // Glowing cyan/green active node
      fillcolor = '#065F46';
      color = '#22D3EE';
      fontcolor = '#ECFEFF';
      penwidth = 3.8;
      classAttr = ', class="dfa-node-active"';
      if (state.isAccepting) {
        const preview = sanitizeLexeme(state.acceptedLexeme ?? '', 14);
        label = `${state.id}\n${state.tokenType}\n"${preview}"`;
        tooltip = `ACTIVE ACCEPT: ${state.tokenType} "${preview}"`;
      } else {
        label = `${state.id}\nActive`;
        tooltip = `ACTIVE STATE ${state.id} (on '${currentStep.inputLabel}')`;
      }
    } else if (state.isAccepting) {
      const styled = getTokenTypeColors(state.tokenType, false);
      fillcolor = styled.fillcolor;
      color = styled.color;
      fontcolor = styled.fontcolor;
      penwidth = 2.3;
      const preview = sanitizeLexeme(state.acceptedLexeme ?? '', 14);
      label = `${state.id}\n${state.tokenType}\n"${preview}"`;
      tooltip = `${state.tokenType}: ${sanitizeLexeme(state.acceptedLexeme ?? '', 30)}`;
    } else {
      fillcolor = '#111827';
      color = '#475569';
      fontcolor = '#CBD5E1';
      penwidth = 1.8;
    }

    lines.push(
      `  ${state.id} [shape=${shape}, label="${escapeDotLabel(label)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}${classAttr}, tooltip="${escapeDotLabel(tooltip)}"];`
    );
  }

  for (const edge of programDFA.transitions) {
    if (!visibleStates.has(edge.from) || !visibleStates.has(edge.to)) continue;
    if (!visibleEdges.has(edge.id)) continue;

    const isLastEdge = edge.id === currentStep.edgeId;
    const target = programDFA.states.find((s) => s.id === edge.to);
    const isErrEdge = Boolean(edge.isError || target?.isError);

    let color = '#64748B';
    let fontcolor = '#94A3B8';
    let penwidth = 1.7;
    let styleAttr = '';
    let classAttr = '';
    let edgeLabel = edge.label;

    if (isErrEdge) {
      color = '#EF4444';
      fontcolor = '#FEE2E2';
      penwidth = isLastEdge ? 3.5 : 2.6;
      styleAttr = ', style=dashed';
      classAttr = ', class="dfa-edge-error"';
      const errCode = target?.errorCode ?? currentStep.errorCode ?? 'ERROR';
      edgeLabel = `${edge.label} · ${errCode}`;
    } else if (isLastEdge) {
      color = '#22D3EE';
      fontcolor = '#A5F3FC';
      penwidth = 3.5;
      classAttr = ', class="dfa-edge-active"';
    } else if (target?.isAccepting) {
      color = getTokenTypeColors(target.tokenType, false).color;
      fontcolor = '#CBD5E1';
      penwidth = 1.9;
    }

    lines.push(
      `  ${edge.from} -> ${edge.to} [label=" ${escapeDotLabel(edgeLabel)} ", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}${styleAttr}${classAttr}];`
    );
  }

  lines.push('}');
  return lines.join('\n');
}

export function generateProgramDFADot(
  programDFA: ProgramTokenDFA,
  mode: LexicalDFAViewId
): string {
  if (mode.startsWith('step:')) {
    const idx = Number(mode.slice('step:'.length));
    return generateProgressiveDFADot(programDFA, Number.isFinite(idx) ? idx : 0);
  }

  const isErrorMode = mode === 'program-errors';
  const isTokenMode = mode.startsWith('token:');
  const chainIndex = isTokenMode ? Number(mode.slice('token:'.length)) : -1;
  const activeChain =
    isTokenMode && Number.isFinite(chainIndex) && chainIndex >= 0
      ? programDFA.chains[chainIndex] ?? null
      : null;

  const errorChains = isErrorMode ? programDFA.chains.filter((c) => c.isError) : [];

  const visibleStateIds = new Set<string>(['S0']);
  let visibleEdgeIds: Set<string> | null = null;

  if (activeChain) {
    for (const sid of activeChain.stateIds) visibleStateIds.add(sid);
    visibleEdgeIds = new Set<string>(activeChain.edgeIds);
  } else if (isErrorMode && errorChains.length > 0) {
    visibleEdgeIds = new Set<string>();
    for (const ec of errorChains) {
      for (const sid of ec.stateIds) visibleStateIds.add(sid);
      for (const eid of ec.edgeIds) visibleEdgeIds.add(eid);
    }
  } else {
    for (const s of programDFA.states) visibleStateIds.add(s.id);
  }

  const compactTree = !activeChain && !isErrorMode && programDFA.states.length > 26;
  const focusedLayout = Boolean(activeChain || isErrorMode);

  const lines: string[] = [
    'digraph CYRA_PROGRAM_DFA {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.35";',
    `  nodesep="${focusedLayout ? '0.55' : compactTree ? '0.28' : '0.35'}";`,
    `  ranksep="${focusedLayout ? '0.85' : compactTree ? '0.45' : '0.6'}";`,
    '  splines=true;',
    '  dpi=110;',
    `  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=${focusedLayout ? 13 : 11.5}, style=filled, penwidth=2.1, margin="${focusedLayout ? '0.2,0.12' : '0.12,0.08'}"];`,
    `  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=${focusedLayout ? 12 : 11}, arrowsize=0.85, penwidth=1.9];`,
    '  __start [shape=point, width=0.22, color="#A79BFF", fillcolor="#A79BFF"];',
    '  __start -> S0 [color="#A79BFF", penwidth=2.6];',
  ];

  for (const state of programDFA.states) {
    if (!visibleStateIds.has(state.id)) continue;

    let shape = 'circle';
    let label = state.id;
    let fillcolor = '#141726';
    let color = '#475569';
    let fontcolor = '#E2E8F0';
    let penwidth = 2.0;
    let classAttr = '';
    let tooltip = `State ${state.id}`;

    if (state.isStart) {
      label = 'S0\nStart';
      fillcolor = '#2A2266';
      color = '#A79BFF';
      fontcolor = '#FFFFFF';
      penwidth = 2.8;
      tooltip = 'Initial start state S0';
    } else if (state.isError) {
      shape = 'doublecircle';
      fillcolor = '#7F1D1D';
      color = '#EF4444';
      fontcolor = '#FFFFFF';
      penwidth = 3.4;
      classAttr = ', class="dfa-node-error"';
      const errCode = state.errorCode ?? 'LEX';
      const errReason = state.errorReason ?? sanitizeLexeme(state.acceptedLexeme ?? '', 14);
      label = `${state.id} (ERROR)\n${errCode}\n${errReason}`;
      tooltip = `${errCode}: ${state.errorMessage ?? errReason}`;
    } else if (state.isAccepting) {
      shape = 'doublecircle';
      const styled = getTokenTypeColors(state.tokenType, false);
      fillcolor = styled.fillcolor;
      color = styled.color;
      fontcolor = styled.fontcolor;
      penwidth = 2.5;
      const preview = sanitizeLexeme(state.acceptedLexeme ?? '', 14);
      label = `${state.id}\n${state.tokenType}\n"${preview}"`;
      tooltip = `${state.tokenType}: ${sanitizeLexeme(state.acceptedLexeme ?? '', 30)}`;
    } else {
      fillcolor = '#131B2E';
      color = '#38BDF8';
      fontcolor = '#BAE6FD';
      penwidth = 1.9;
    }

    if (activeChain && state.id === activeChain.acceptStateId && !state.isError) {
      penwidth = 3.2;
      classAttr = ', class="dfa-node-active"';
    }

    lines.push(
      `  ${state.id} [shape=${shape}, label="${escapeDotLabel(label)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}${classAttr}, tooltip="${escapeDotLabel(tooltip)}"];`
    );
  }

  for (const edge of programDFA.transitions) {
    if (!visibleStateIds.has(edge.from) || !visibleStateIds.has(edge.to)) continue;
    if (visibleEdgeIds && !visibleEdgeIds.has(edge.id)) continue;

    const target = programDFA.states.find((s) => s.id === edge.to);
    const isErrEdge =
      edge.isError ||
      Boolean(target?.isError) ||
      Boolean(activeChain?.isError && edge.to === activeChain.acceptStateId);
    const color = isErrEdge
      ? '#EF4444'
      : target?.isAccepting
        ? getTokenTypeColors(target.tokenType, false).color
        : '#38BDF8';
    const fontcolor = isErrEdge ? '#FEE2E2' : '#E0F2FE';
    const penwidth = isErrEdge ? 3.0 : activeChain ? 2.6 : 1.9;
    const styleAttr = isErrEdge ? ', style=dashed' : '';
    const classAttr = isErrEdge ? ', class="dfa-edge-error"' : '';
    const edgeLabel = isErrEdge
      ? `${edge.label} · ${target?.errorCode ?? 'ERROR'}`
      : edge.label;

    lines.push(
      `  ${edge.from} -> ${edge.to} [label=" ${escapeDotLabel(edgeLabel)} ", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}${styleAttr}${classAttr}];`
    );
  }

  lines.push('}');
  return lines.join('\n');
}

export function buildProgramDFAViews(
  lexer: Pick<LexerResult, 'tokens' | 'errors' | 'dfaTrace' | 'summary' | 'traversedStates' | 'traversedEdges'> | null
): DynamicDFAView[] {
  const programDFA = buildProgramTokenDFA(lexer);
  const views: DynamicDFAView[] = [];

  programDFA.progressiveSteps.forEach((step, idx) => {
    const cleanLex = sanitizeLexeme(step.lexeme, 14);
    views.push({
      id: `step:${idx}`,
      label: `Step ${step.step}: State ${step.from} → ${step.to}${step.isError ? ' (ERROR)' : ''}`,
      shortLabel: `Step ${step.step}: ${step.from} → ${step.to}`,
      subtitle: step.isError
        ? `Input '${step.inputLabel}' · ${step.errorCode ?? 'LEX'}: ${step.errorReason}`
        : `Input '${step.inputLabel}' · ${step.isAcceptStep ? `Accept ${step.tokenType} "${cleanLex}"` : `Scanning "${cleanLex}"`}`,
      badge: step.isError ? 'ERROR' : step.isAcceptStep ? step.tokenType : 'STEP',
      description: step.isError
        ? `Lexical error halt at ${step.to} (${step.errorCode}): ${step.errorMessage ?? step.errorReason}`
        : step.action,
      focusStateId: step.to,
      lexemes: [step.lexeme],
    });
  });

  const errChains = programDFA.chains.filter((c) => c.isError);
  if (errChains.length > 0) {
    views.push({
      id: 'program-errors',
      label: `Error Path Only (${errChains.length} Lexical Error${errChains.length > 1 ? 's' : ''})`,
      shortLabel: 'Error Path Only',
      subtitle: errChains.map((c) => `${sanitizeLexeme(c.lexeme, 10)} → ${c.acceptStateId}`).join(', '),
      badge: 'Error',
      description: 'Isolates every invalid character or malformed token path in the current code.',
    });
  }

  views.push({
    id: 'execution',
    label: `Full Input DFA View (${programDFA.states.length} Dynamic States)`,
    shortLabel: 'Full Input DFA View',
    subtitle: `${programDFA.chains.length} token(s) · ${programDFA.transitions.length} transitions (no static states)`,
    badge: 'Program DFA',
    description:
      'Complete deterministic prefix-tree DFA generated dynamically solely from the tokens and errors in your current CYRA code.',
  });

  return views;
}

export interface DFADotOptions {
  mode: LexicalDFAViewId;
  traversedStates: Set<string>;
  traversedEdges: Set<string>;
  errorStates: Set<string>;
  selectedState?: string | null;
  stateLexemes?: Record<string, string[]>;
}

function escapeDotLabel(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function generateDFADot(options: DFADotOptions): string {
  const { mode, traversedStates, traversedEdges, errorStates, selectedState, stateLexemes } = options;
  const viewMeta = LEXICAL_DFA_VIEWS.find((v) => v.id === mode);
  const isStateMode = mode.startsWith('state:');
  const focusStateId = isStateMode ? mode.slice('state:'.length) : null;
  const isFocusedSubgraph = Boolean(viewMeta?.states) || isStateMode;

  const lines: string[] = [
    'digraph CYRA_LEXICAL_DFA {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.4";',
    '  nodesep="0.65";',
    '  ranksep="0.95";',
    '  splines=true;',
    '  dpi=110;',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=13, style=filled, penwidth=2.3, margin="0.22,0.14"];',
    '  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=11.5, arrowsize=0.95, penwidth=2.0];',
  ];

  // Determine edges and states to include
  const activeStates = new Set<string>();
  let allowedEdgeIds: Set<string> | null = null;

  if (focusStateId) {
    activeStates.add(focusStateId);
    const traversedTouching = CYRA_DFA_TRANSITIONS.filter(
      (rule) =>
        (rule.from === focusStateId || rule.to === focusStateId) && traversedEdges.has(rule.id)
    );
    const touchingRules =
      traversedTouching.length > 0
        ? traversedTouching
        : CYRA_DFA_TRANSITIONS.filter(
            (rule) => rule.from === focusStateId || rule.to === focusStateId
          );

    allowedEdgeIds = new Set(touchingRules.map((r) => r.id));
    for (const r of touchingRules) {
      activeStates.add(r.from);
      activeStates.add(r.to);
    }
  } else if (mode === 'execution') {
    activeStates.add('q0');
    for (const s of traversedStates) activeStates.add(s);
    for (const e of traversedEdges) {
      const [from, to] = e.split('->');
      if (from) activeStates.add(from);
      if (to) activeStates.add(to);
    }
  } else if (viewMeta?.states) {
    activeStates.add('q0');
    for (const s of viewMeta.states) activeStates.add(s);
  } else {
    for (const s of CYRA_DFA_STATES) activeStates.add(s.id);
  }

  if (activeStates.has('q0')) {
    lines.push('  __start [shape=point, width=0.22, color="#A79BFF", fillcolor="#A79BFF"];');
    lines.push('  __start -> q0 [color="#A79BFF", penwidth=2.8];');
  }

  for (const state of CYRA_DFA_STATES) {
    if (!activeStates.has(state.id)) continue;

    const isTraversed = traversedStates.has(state.id);
    const isErrorHit = errorStates.has(state.id);
    const isSelected = selectedState === state.id;
    const isFocusTarget = focusStateId === state.id;

    let shape = state.isAccepting ? 'doublecircle' : 'circle';
    let fillcolor = '#141726';
    let color = '#475569';
    let fontcolor = '#E2E8F0';
    let penwidth = 2.1;

    if (state.isStart) {
      fillcolor = '#2A2266';
      color = '#A79BFF';
      fontcolor = '#FFFFFF';
      penwidth = 2.8;
    } else if (state.isError) {
      shape = 'doublecircle';
      if (isErrorHit || mode === 'errors' || isFocusTarget) {
        fillcolor = '#7F1D1D';
        color = '#F87171';
        fontcolor = '#FFFFFF';
        penwidth = 2.8;
      } else {
        fillcolor = '#2A1215';
        color = '#B91C1C';
        fontcolor = '#FCA5A5';
        penwidth = 2.2;
      }
    } else if (isTraversed || isFocusedSubgraph) {
      if (state.isAccepting) {
        fillcolor = '#064E3B';
        color = '#34D399';
        fontcolor = '#ECFDF5';
        penwidth = 2.6;
      } else {
        fillcolor = '#172554';
        color = '#38BDF8';
        fontcolor = '#F0F9FF';
        penwidth = 2.4;
      }
    } else if (state.isAccepting) {
      fillcolor = '#0F172A';
      color = '#64748B';
      fontcolor = '#E2E8F0';
      penwidth = 2.2;
    }

    if (isSelected || isFocusTarget) {
      color = '#FBBF24';
      penwidth = 3.6;
    }

    let nodeLabel = state.label;
    if ((mode === 'execution' || isStateMode) && state.id !== 'q0' && state.id !== 'q8') {
      const preview = formatLexemePreview(stateLexemes?.[state.id]);
      if (preview) {
        nodeLabel += preview;
      }
    }

    const extraFontSize = isFocusTarget ? ', fontsize=14' : '';
    lines.push(
      `  ${state.id} [shape=${shape}, label="${escapeDotLabel(nodeLabel)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}${extraFontSize}, tooltip="${escapeDotLabel(state.description)}"];`
    );
  }

  for (const rule of CYRA_DFA_TRANSITIONS) {
    if (!activeStates.has(rule.from) || !activeStates.has(rule.to)) continue;
    if (allowedEdgeIds && !allowedEdgeIds.has(rule.id)) continue;

    const isTraversed = traversedEdges.has(rule.id);

    if (mode === 'execution' && !isTraversed) continue;
    if (mode === 'errors' && rule.to !== 'qERR') continue;

    let color = '#475569';
    let fontcolor = '#CBD5E1';
    let penwidth = 1.6;

    if (isTraversed) {
      if (rule.to === 'qERR') {
        color = '#F87171';
        fontcolor = '#FEE2E2';
        penwidth = 2.8;
      } else {
        color = '#22D3EE';
        fontcolor = '#ECFEFF';
        penwidth = 2.8;
      }
    } else if (isFocusedSubgraph) {
      if (rule.to === 'qERR') {
        color = '#F87171';
        fontcolor = '#FECACA';
        penwidth = 2.2;
      } else {
        color = '#38BDF8';
        fontcolor = '#E0F2FE';
        penwidth = 2.1;
      }
    }

    let edgeLabel = rule.label;
    if (rule.id === 'q1->q6' && (mode === 'execution' || isStateMode)) {
      const wordOps = (stateLexemes?.['q6'] ?? []).filter((op) => op !== '=');
      if (wordOps.length > 0) {
        const shown = wordOps.slice(0, 3).map((op) => sanitizeLexeme(op, 10));
        const extra = wordOps.length > 3 ? ` +${wordOps.length - 3}` : '';
        edgeLabel = `${shown.join(', ')}${extra}`;
      }
    }

    lines.push(
      `  ${rule.from} -> ${rule.to} [label=" ${escapeDotLabel(edgeLabel)} ", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}];`
    );
  }

  lines.push('}');
  return lines.join('\n');
}
