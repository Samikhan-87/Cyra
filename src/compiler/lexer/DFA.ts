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
  { id: 'q6', label: 'q6\nOperator', description: 'Arithmetic, relational, assignment, logical, or inc/dec operator', isAccepting: true },
  { id: 'q6_amp', label: 'q6&\nAmp', description: 'Single & seen, expecting second &' },
  { id: 'q6_pipe', label: 'q6|\nPipe', description: 'Single | seen, expecting second |' },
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

  // Operators & Comments
  { id: 'q0->q6', from: 'q0', to: 'q6', label: '+ - * / % = ! < >', action: 'Begin operator' },
  { id: 'q6->q6', from: 'q6', to: 'q6', label: '= + -', action: 'Longest-match 2-char op' },
  { id: 'q0->q6_amp', from: 'q0', to: 'q6_amp', label: '&', action: 'Begin logical AND' },
  { id: 'q6_amp->q6', from: 'q6_amp', to: 'q6', label: '&', action: 'Accept &&' },
  { id: 'q6_amp->qERR', from: 'q6_amp', to: 'qERR', label: '[^&]', action: 'Invalid single &' },
  { id: 'q0->q6_pipe', from: 'q0', to: 'q6_pipe', label: '|', action: 'Begin logical OR' },
  { id: 'q6_pipe->q6', from: 'q6_pipe', to: 'q6', label: '|', action: 'Accept ||' },
  { id: 'q6_pipe->qERR', from: 'q6_pipe', to: 'qERR', label: '[^|]', action: 'Invalid single |' },

  // Comments from /
  { id: 'q6->q9', from: 'q6', to: 'q9', label: '//', action: 'Enter line comment' },
  { id: 'q9->q9', from: 'q9', to: 'q9', label: '[^\\n]', action: 'Skip comment char' },
  { id: 'q6->q10', from: 'q6', to: 'q10', label: '/*', action: 'Enter block comment' },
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
    label: '05. Operators (+, >=, &&, ||)',
    description: 'Handles single-char and longest-match 2-char operators plus logical && and ||.',
    states: ['q0', 'q6', 'q6_amp', 'q6_pipe', 'qERR'],
  },
  {
    id: 'comments',
    label: '06. Comments (// and /* */)',
    description: 'Skips single-line // and block /* ... */ comments (with unterminated check).',
    states: ['q0', 'q6', 'q9', 'q10', 'q11', 'q12', 'qERR'],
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
    states: ['q0', 'q2', 'q2_dot', 'q3', 'q4_open', 'q5_open', 'q5_char', 'q6_amp', 'q6_pipe', 'q10', 'q11', 'qERR'],
  },
  {
    id: 'complete',
    label: 'Complete Full Lexical DFA (All 22 States)',
    description: 'Displays the entire deterministic finite automaton for the CYRA lexer.',
  },
];

export interface DFADotOptions {
  mode: 'complete' | 'execution' | DFAScopeId;
  traversedStates: Set<string>;
  traversedEdges: Set<string>;
  errorStates: Set<string>;
  selectedState?: string | null;
}

function escapeDotLabel(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function generateDFADot(options: DFADotOptions): string {
  const { mode, traversedStates, traversedEdges, errorStates, selectedState } = options;
  const viewMeta = LEXICAL_DFA_VIEWS.find((v) => v.id === mode);
  const isFocusedSubgraph = Boolean(viewMeta?.states);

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
    '  __start [shape=point, width=0.22, color="#A79BFF", fillcolor="#A79BFF"];',
    '  __start -> q0 [color="#A79BFF", penwidth=2.8];',
  ];

  // Determine which states to include
  const activeStates = new Set<string>(['q0']);
  if (mode === 'execution') {
    for (const s of traversedStates) activeStates.add(s);
    for (const e of traversedEdges) {
      const [from, to] = e.split('->');
      if (from) activeStates.add(from);
      if (to) activeStates.add(to);
    }
  } else if (viewMeta?.states) {
    for (const s of viewMeta.states) activeStates.add(s);
  } else {
    for (const s of CYRA_DFA_STATES) activeStates.add(s.id);
  }

  for (const state of CYRA_DFA_STATES) {
    if (!activeStates.has(state.id)) continue;

    const isTraversed = traversedStates.has(state.id);
    const isErrorHit = errorStates.has(state.id);
    const isSelected = selectedState === state.id;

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
      if (isErrorHit || mode === 'errors') {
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

    if (isSelected) {
      color = '#F59E0B';
      penwidth = 3.2;
    }

    lines.push(
      `  ${state.id} [shape=${shape}, label="${escapeDotLabel(state.label)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}, tooltip="${escapeDotLabel(state.description)}"];`
    );
  }

  for (const rule of CYRA_DFA_TRANSITIONS) {
    if (!activeStates.has(rule.from) || !activeStates.has(rule.to)) continue;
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

    lines.push(
      `  ${rule.from} -> ${rule.to} [label=" ${escapeDotLabel(rule.label)} ", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}];`
    );
  }

  lines.push('}');
  return lines.join('\n');
}
