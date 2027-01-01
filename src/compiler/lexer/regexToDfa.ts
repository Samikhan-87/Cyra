/**
 * Pure TypeScript Regular Expression -> Automaton Pipeline
 *
 *   RE (regex AST) -> NFA (Thompson's construction)
 *                  -> DFA (subset construction)
 *                  -> Minimized DFA (partition refinement)
 *
 * Zero hardcoded graphs and zero external regex libraries (no Python re / NLTK).
 * Uses exact disjoint character-interval partitioning (minterms) over Unicode
 * code points [0, 0x10FFFF] so character classes like [a-zA-Z_], [^"\\\n], and
 * overlapping literals produce exact, compact deterministic transitions.
 */

export interface CharRange {
  start: number; // inclusive code point
  end: number;   // inclusive code point
}

export interface AlphabetSymbol {
  id: number;
  label: string;
  ranges: CharRange[];
}

export interface NFATransition {
  from: number;
  to: number;
  symbolId: number | null; // null = epsilon (ε)
}

export interface NFA {
  states: number[];
  start: number;
  accept: number;
  transitions: NFATransition[];
  alphabet: AlphabetSymbol[];
}

export interface RawDFAState {
  id: number;
  nfaStates: number[];
  isAccepting: boolean;
}

export interface RawDFATransition {
  from: number;
  to: number;
  symbolId: number;
}

export interface RawDFA {
  states: RawDFAState[];
  start: number;
  transitions: RawDFATransition[];
  alphabet: AlphabetSymbol[];
}

export interface MinDFAState {
  id: string;        // q0, q1, q2, ...
  index: number;     // 0, 1, 2, ...
  isStart: boolean;
  isAccepting: boolean;
  mergedFrom: number[]; // indices of RawDFA states merged into this state
  nfaStates: number[];  // union of underlying NFA state IDs
}

export interface MinDFATransition {
  from: string;      // e.g. 'q0'
  to: string;        // e.g. 'q1'
  symbolIds: number[];
  label: string;     // clean merged edge label e.g. '[a-zA-Z0-9_]'
}

export interface MinimizedDFA {
  regex: string;
  alphabet: AlphabetSymbol[];
  states: MinDFAState[];
  startState: string;
  acceptStates: string[];
  transitions: MinDFATransition[];
  /** Lookup table: stateId -> symbolId -> targetStateId */
  delta: Record<string, Record<number, string>>;
  pipeline: {
    nfa: NFA;
    rawDfa: RawDFA;
    nfaStates: number;
    nfaTransitions: number;
    rawDfaStates: number;
    rawDfaTransitions: number;
    minDfaStates: number;
    minDfaTransitions: number;
  };
}

export interface SimulationStep {
  stepIndex: number;   // 0-based index into input characters
  char: string;
  charDisplay: string;
  fromState: string;
  toState: string | null; // null if rejected (no transition)
  symbolId: number | null;
  edgeLabel: string | null;
  isError: boolean;
  reason: string;
}

export interface SimulationResult {
  input: string;
  accepted: boolean;
  finalState: string;
  steps: SimulationStep[];
  rejectionReason: string | null;
}

// ============================================================================
// 1. Regex AST & Recursive-Descent Parser
// ============================================================================

type RegexAST =
  | { kind: 'empty' }
  | { kind: 'class'; ranges: CharRange[]; negated: boolean; rawLabel?: string }
  | { kind: 'concat'; left: RegexAST; right: RegexAST }
  | { kind: 'union'; left: RegexAST; right: RegexAST }
  | { kind: 'star'; inner: RegexAST }
  | { kind: 'plus'; inner: RegexAST }
  | { kind: 'optional'; inner: RegexAST };

const MAX_CODE_POINT = 0x10ffff;

function normalizeRanges(ranges: CharRange[]): CharRange[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: CharRange[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur.start <= last.end + 1) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function complementRanges(ranges: CharRange[]): CharRange[] {
  const norm = normalizeRanges(ranges);
  const result: CharRange[] = [];
  let cursor = 0;
  for (const r of norm) {
    if (cursor < r.start) {
      result.push({ start: cursor, end: r.start - 1 });
    }
    cursor = r.end + 1;
  }
  if (cursor <= MAX_CODE_POINT) {
    result.push({ start: cursor, end: MAX_CODE_POINT });
  }
  return result;
}

function resolveRanges(ranges: CharRange[], negated: boolean): CharRange[] {
  const norm = normalizeRanges(ranges);
  return negated ? complementRanges(norm) : norm;
}

function parseEscapeChar(ch: string): number {
  switch (ch) {
    case 'n': return 10;  // \n
    case 'r': return 13;  // \r
    case 't': return 9;   // \t
    case '0': return 0;
    default: return ch.codePointAt(0) ?? ch.charCodeAt(0);
  }
}

class RegexParser {
  private src: string;
  private pos = 0;

  constructor(src: string) {
    this.src = src;
  }

  public parse(): RegexAST {
    if (this.src.length === 0) return { kind: 'empty' };
    const ast = this.parseUnion();
    if (this.pos < this.src.length) {
      throw new Error(`Unexpected character '${this.src[this.pos]}' at index ${this.pos} in regex /${this.src}/`);
    }
    return ast;
  }

  private peek(): string {
    return this.src[this.pos] ?? '';
  }

  private consume(): string {
    return this.src[this.pos++] ?? '';
  }

  private parseUnion(): RegexAST {
    let left = this.parseConcat();
    while (this.peek() === '|') {
      this.consume();
      const right = this.parseConcat();
      left = { kind: 'union', left, right };
    }
    return left;
  }

  private parseConcat(): RegexAST {
    let node: RegexAST | null = null;
    while (this.pos < this.src.length && this.peek() !== '|' && this.peek() !== ')') {
      const next = this.parseQuantified();
      node = node === null ? next : { kind: 'concat', left: node, right: next };
    }
    return node ?? { kind: 'empty' };
  }

  private parseQuantified(): RegexAST {
    let atom = this.parseAtom();
    while (this.pos < this.src.length) {
      const q = this.peek();
      if (q === '*') {
        this.consume();
        atom = { kind: 'star', inner: atom };
      } else if (q === '+') {
        this.consume();
        atom = { kind: 'plus', inner: atom };
      } else if (q === '?') {
        this.consume();
        atom = { kind: 'optional', inner: atom };
      } else {
        break;
      }
    }
    return atom;
  }

  private parseAtom(): RegexAST {
    const ch = this.peek();
    if (ch === '(') {
      this.consume();
      const inner = this.parseUnion();
      if (this.peek() !== ')') {
        throw new Error(`Missing closing ')' in regex /${this.src}/`);
      }
      this.consume();
      return inner;
    }
    if (ch === '[') {
      return this.parseCharClass();
    }
    if (ch === '.') {
      this.consume();
      return {
        kind: 'class',
        ranges: [{ start: 10, end: 10 }],
        negated: true,
        rawLabel: '.',
      };
    }
    if (ch === '\\') {
      this.consume();
      if (this.pos >= this.src.length) {
        throw new Error(`Trailing backslash in regex /${this.src}/`);
      }
      const esc = this.consume();
      const cp = parseEscapeChar(esc);
      return {
        kind: 'class',
        ranges: [{ start: cp, end: cp }],
        negated: false,
      };
    }
    this.consume();
    const cp = ch.codePointAt(0) ?? ch.charCodeAt(0);
    return {
      kind: 'class',
      ranges: [{ start: cp, end: cp }],
      negated: false,
    };
  }

  private parseCharClass(): RegexAST {
    const startIdx = this.pos;
    this.consume(); // '['
    let negated = false;
    if (this.peek() === '^') {
      negated = true;
      this.consume();
    }
    const ranges: CharRange[] = [];
    while (this.pos < this.src.length && this.peek() !== ']') {
      const first = this.readClassChar();
      if (this.peek() === '-' && this.pos + 1 < this.src.length && this.src[this.pos + 1] !== ']') {
        this.consume(); // '-'
        const last = this.readClassChar();
        if (last < first) {
          throw new Error(`Invalid character range in regex /${this.src}/`);
        }
        ranges.push({ start: first, end: last });
      } else {
        ranges.push({ start: first, end: first });
      }
    }
    if (this.peek() !== ']') {
      throw new Error(`Unclosed '[' in regex /${this.src}/`);
    }
    this.consume(); // ']'
    const rawLabel = this.src.slice(startIdx, this.pos);
    return {
      kind: 'class',
      ranges,
      negated,
      rawLabel,
    };
  }

  private readClassChar(): number {
    const ch = this.consume();
    if (ch === '\\') {
      if (this.pos >= this.src.length) {
        throw new Error(`Trailing backslash inside character class in regex /${this.src}/`);
      }
      return parseEscapeChar(this.consume());
    }
    return ch.codePointAt(0) ?? ch.charCodeAt(0);
  }
}

// ============================================================================
// 2. Disjoint Alphabet Partitioning (Minterms)
// ============================================================================

function collectClassNodes(ast: RegexAST, out: CharRange[][]): void {
  switch (ast.kind) {
    case 'empty':
      return;
    case 'class':
      out.push(resolveRanges(ast.ranges, ast.negated));
      return;
    case 'concat':
    case 'union':
      collectClassNodes(ast.left, out);
      collectClassNodes(ast.right, out);
      return;
    case 'star':
    case 'plus':
    case 'optional':
      collectClassNodes(ast.inner, out);
      return;
  }
}

export function formatCodePoint(cp: number): string {
  switch (cp) {
    case 9: return '\\t';
    case 10: return '\\n';
    case 13: return '\\r';
    case 32: return '␣';
    case 0: return '\\0';
    default:
      if (cp < 32 || cp === 127) {
        return `\\x${cp.toString(16).padStart(2, '0')}`;
      }
      return String.fromCodePoint(cp);
  }
}

function formatRangeCompact(r: CharRange): string {
  if (r.start === r.end) return formatCodePoint(r.start);
  if (r.start === 0 && r.end === MAX_CODE_POINT) return 'any';
  if (r.start + 1 === r.end) {
    return `${formatCodePoint(r.start)},${formatCodePoint(r.end)}`;
  }
  return `${formatCodePoint(r.start)}-${formatCodePoint(r.end)}`;
}

function rangesContainAll(haystack: CharRange[], needle: CharRange): boolean {
  for (const r of haystack) {
    if (r.start <= needle.start && r.end >= needle.end) return true;
  }
  return false;
}

/**
 * Formats a set of disjoint ranges into a concise, readable textbook label.
 * Recognizes negated complements (e.g. [^"\\\n], [^*], [^*\/], [^\n]) automatically.
 */
export function formatRangesLabel(ranges: CharRange[]): string {
  const norm = normalizeRanges(ranges);
  if (norm.length === 0) return '∅';
  if (norm.length === 1 && norm[0].start === 0 && norm[0].end === MAX_CODE_POINT) {
    return 'any';
  }
  // If single char, print it directly without brackets
  if (norm.length === 1 && norm[0].start === norm[0].end) {
    return formatCodePoint(norm[0].start);
  }

  // Prefer negated notation when the complement is much smaller (e.g., [^"\\\n] or [^*])
  const comp = complementRanges(norm);
  const compSize = comp.reduce((acc, r) => acc + (r.end - r.start + 1), 0);
  if (compSize > 0 && compSize <= 4 && comp.length <= 4) {
    const inner = comp.map((r) => formatRangeCompact(r)).join('');
    return `[^${inner}]`;
  }

  // Check if all ranges are small single-character punctuation (like delimiters)
  const totalSpan = norm.reduce((acc, r) => acc + (r.end - r.start + 1), 0);
  if (totalSpan <= 10 && norm.every((r) => r.end - r.start <= 1)) {
    const items = norm.flatMap((r) =>
      r.start === r.end
        ? [formatCodePoint(r.start)]
        : [formatCodePoint(r.start), formatCodePoint(r.end)]
    );
    if (items.length === 1) return items[0];
    return `[${items.join('')}]`;
  }

  return `[${norm.map((r) => formatRangeCompact(r)).join('')}]`;
}

function buildAlphabet(ast: RegexAST): AlphabetSymbol[] {
  const classSets: CharRange[][] = [];
  collectClassNodes(ast, classSets);

  if (classSets.length === 0) return [];

  // Collect all boundary code points [start, end + 1]
  const pointsSet = new Set<number>([0, MAX_CODE_POINT + 1]);
  for (const ranges of classSets) {
    for (const r of ranges) {
      pointsSet.add(r.start);
      pointsSet.add(r.end + 1);
    }
  }
  const points = Array.from(pointsSet).sort((a, b) => a - b);

  // Group elementary intervals by their membership signature across all class atoms
  const groups = new Map<string, CharRange[]>();
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1] - 1;
    if (start > end) continue;
    const interval: CharRange = { start, end };
    let sig = '';
    let matchesAny = false;
    for (let j = 0; j < classSets.length; j++) {
      const hit = rangesContainAll(classSets[j], interval);
      sig += hit ? '1' : '0';
      if (hit) matchesAny = true;
    }
    if (!matchesAny) continue; // Characters not matching any atom in the regex always reject
    let list = groups.get(sig);
    if (!list) {
      list = [];
      groups.set(sig, list);
    }
    list.push(interval);
  }

  const alphabet: AlphabetSymbol[] = [];
  let nextId = 0;
  for (const list of groups.values()) {
    const merged = normalizeRanges(list);
    alphabet.push({
      id: nextId++,
      label: formatRangesLabel(merged),
      ranges: merged,
    });
  }

  // Deterministic ordering by smallest code point
  alphabet.sort((a, b) => a.ranges[0].start - b.ranges[0].start);
  alphabet.forEach((sym, i) => {
    sym.id = i;
  });

  return alphabet;
}

function matchingSymbolIds(ranges: CharRange[], alphabet: AlphabetSymbol[]): number[] {
  const ids: number[] = [];
  for (const sym of alphabet) {
    if (rangesContainAll(ranges, sym.ranges[0])) {
      ids.push(sym.id);
    }
  }
  return ids;
}

// ============================================================================
// 3. Thompson's Construction: RE -> NFA
// ============================================================================

interface NFAFragment {
  start: number;
  accept: number;
}

export function buildNFAFromRegex(regex: string): NFA {
  const ast = new RegexParser(regex).parse();
  const alphabet = buildAlphabet(ast);

  let nextState = 0;
  const states: number[] = [];
  const transitions: NFATransition[] = [];

  const newState = (): number => {
    const id = nextState++;
    states.push(id);
    return id;
  };

  const addEdge = (from: number, to: number, symbolId: number | null) => {
    transitions.push({ from, to, symbolId });
  };

  const compile = (node: RegexAST): NFAFragment => {
    switch (node.kind) {
      case 'empty': {
        const s = newState();
        const a = newState();
        addEdge(s, a, null);
        return { start: s, accept: a };
      }
      case 'class': {
        const s = newState();
        const a = newState();
        const resolved = resolveRanges(node.ranges, node.negated);
        const symIds = matchingSymbolIds(resolved, alphabet);
        for (const symId of symIds) {
          addEdge(s, a, symId);
        }
        return { start: s, accept: a };
      }
      case 'concat': {
        const left = compile(node.left);
        const right = compile(node.right);
        addEdge(left.accept, right.start, null);
        return { start: left.start, accept: right.accept };
      }
      case 'union': {
        const s = newState();
        const a = newState();
        const left = compile(node.left);
        const right = compile(node.right);
        addEdge(s, left.start, null);
        addEdge(s, right.start, null);
        addEdge(left.accept, a, null);
        addEdge(right.accept, a, null);
        return { start: s, accept: a };
      }
      case 'star': {
        const s = newState();
        const a = newState();
        const inner = compile(node.inner);
        addEdge(s, inner.start, null);
        addEdge(s, a, null);
        addEdge(inner.accept, inner.start, null);
        addEdge(inner.accept, a, null);
        return { start: s, accept: a };
      }
      case 'plus': {
        const s = newState();
        const a = newState();
        const inner = compile(node.inner);
        addEdge(s, inner.start, null);
        addEdge(inner.accept, inner.start, null);
        addEdge(inner.accept, a, null);
        return { start: s, accept: a };
      }
      case 'optional': {
        const s = newState();
        const a = newState();
        const inner = compile(node.inner);
        addEdge(s, inner.start, null);
        addEdge(s, a, null);
        addEdge(inner.accept, a, null);
        return { start: s, accept: a };
      }
    }
  };

  const frag = compile(ast);
  return {
    states,
    start: frag.start,
    accept: frag.accept,
    transitions,
    alphabet,
  };
}

// ============================================================================
// 4. Subset Construction: NFA -> Raw DFA
// ============================================================================

export function nfaToDfa(nfa: NFA): RawDFA {
  // Build fast adjacency maps
  const epsAdj = new Map<number, number[]>();
  const symAdj = new Map<number, Map<number, number[]>>();

  for (const t of nfa.transitions) {
    if (t.symbolId === null) {
      let list = epsAdj.get(t.from);
      if (!list) {
        list = [];
        epsAdj.set(t.from, list);
      }
      list.push(t.to);
    } else {
      let bySym = symAdj.get(t.from);
      if (!bySym) {
        bySym = new Map<number, number[]>();
        symAdj.set(t.from, bySym);
      }
      let list = bySym.get(t.symbolId);
      if (!list) {
        list = [];
        bySym.set(t.symbolId, list);
      }
      list.push(t.to);
    }
  }

  const epsilonClosure = (seeds: number[]): number[] => {
    const visited = new Set<number>(seeds);
    const stack = [...seeds];
    while (stack.length > 0) {
      const s = stack.pop()!;
      const nexts = epsAdj.get(s);
      if (!nexts) continue;
      for (const n of nexts) {
        if (!visited.has(n)) {
          visited.add(n);
          stack.push(n);
        }
      }
    }
    return Array.from(visited).sort((a, b) => a - b);
  };

  const move = (states: number[], symId: number): number[] => {
    const out = new Set<number>();
    for (const s of states) {
      const nexts = symAdj.get(s)?.get(symId);
      if (!nexts) continue;
      for (const n of nexts) out.add(n);
    }
    return Array.from(out);
  };

  const keyOf = (set: number[]): string => set.join(',');

  const startSet = epsilonClosure([nfa.start]);
  const states: RawDFAState[] = [
    {
      id: 0,
      nfaStates: startSet,
      isAccepting: startSet.includes(nfa.accept),
    },
  ];
  const stateByKey = new Map<string, number>([[keyOf(startSet), 0]]);
  const transitions: RawDFATransition[] = [];
  const queue: number[] = [0];

  while (queue.length > 0) {
    const curId = queue.shift()!;
    const curSet = states[curId].nfaStates;

    for (const sym of nfa.alphabet) {
      const moved = move(curSet, sym.id);
      if (moved.length === 0) continue;
      const targetSet = epsilonClosure(moved);
      const targetKey = keyOf(targetSet);

      let targetId = stateByKey.get(targetKey);
      if (targetId === undefined) {
        targetId = states.length;
        stateByKey.set(targetKey, targetId);
        states.push({
          id: targetId,
          nfaStates: targetSet,
          isAccepting: targetSet.includes(nfa.accept),
        });
        queue.push(targetId);
      }

      transitions.push({
        from: curId,
        to: targetId,
        symbolId: sym.id,
      });
    }
  }

  return {
    states,
    start: 0,
    transitions,
    alphabet: nfa.alphabet,
  };
}

// ============================================================================
// 5. DFA Minimization (Partition Refinement over Accepting / Non-Accepting)
// ============================================================================

export function minimizeDfa(regex: string, nfa: NFA, rawDfa: RawDFA): MinimizedDFA {
  const numStates = rawDfa.states.length;
  const alphabet = rawDfa.alphabet;

  // Build transition lookup matrix: delta[state][symId] -> target | -1 (implicit dead)
  const rawDelta: number[][] = Array.from({ length: numStates }, () =>
    new Array<number>(alphabet.length).fill(-1)
  );
  for (const t of rawDfa.transitions) {
    rawDelta[t.from][t.symbolId] = t.to;
  }

  // Initial partition: accepting vs non-accepting
  const accepting: number[] = [];
  const nonAccepting: number[] = [];
  for (const s of rawDfa.states) {
    if (s.isAccepting) accepting.push(s.id);
    else nonAccepting.push(s.id);
  }

  let partitions: number[][] = [];
  if (nonAccepting.length > 0) partitions.push(nonAccepting);
  if (accepting.length > 0) partitions.push(accepting);
  if (partitions.length === 0) {
    partitions = [[0]];
  }

  // Refine partitions until fixed point
  let changed = true;
  while (changed) {
    changed = false;
    const partOf = new Array<number>(numStates).fill(-1);
    partitions.forEach((group, gIdx) => {
      for (const sId of group) partOf[sId] = gIdx;
    });

    const nextPartitions: number[][] = [];
    for (const group of partitions) {
      if (group.length <= 1) {
        nextPartitions.push(group);
        continue;
      }

      const subGroups = new Map<string, number[]>();
      for (const sId of group) {
        let sig = '';
        for (let symId = 0; symId < alphabet.length; symId++) {
          const target = rawDelta[sId][symId];
          const pIdx = target === -1 ? -1 : partOf[target];
          sig += `${pIdx},`;
        }
        let bucket = subGroups.get(sig);
        if (!bucket) {
          bucket = [];
          subGroups.set(sig, bucket);
        }
        bucket.push(sId);
      }

      if (subGroups.size > 1) {
        changed = true;
      }
      for (const bucket of subGroups.values()) {
        nextPartitions.push(bucket);
      }
    }
    partitions = nextPartitions;
  }

  // Map each raw state to its final partition index
  const partOf = new Array<number>(numStates).fill(0);
  partitions.forEach((group, gIdx) => {
    for (const sId of group) partOf[sId] = gIdx;
  });

  // BFS-order partitions starting from the partition containing rawDfa.start
  // so that start state is ALWAYS q0 and states number naturally left-to-right.
  const startPart = partOf[rawDfa.start];
  const order: number[] = [startPart];
  const seenPart = new Set<number>([startPart]);
  let head = 0;

  while (head < order.length) {
    const pIdx = order[head++];
    const rep = partitions[pIdx][0];
    for (let symId = 0; symId < alphabet.length; symId++) {
      const targetRaw = rawDelta[rep][symId];
      if (targetRaw === -1) continue;
      const targetPart = partOf[targetRaw];
      if (!seenPart.has(targetPart)) {
        seenPart.add(targetPart);
        order.push(targetPart);
      }
    }
  }

  const partToMinIdx = new Map<number, number>();
  order.forEach((pIdx, idx) => partToMinIdx.set(pIdx, idx));

  const states: MinDFAState[] = order.map((pIdx, idx) => {
    const group = partitions[pIdx];
    const nfaSet = new Set<number>();
    let isAccepting = false;
    for (const rawId of group) {
      if (rawDfa.states[rawId].isAccepting) isAccepting = true;
      for (const ns of rawDfa.states[rawId].nfaStates) nfaSet.add(ns);
    }
    return {
      id: `q${idx}`,
      index: idx,
      isStart: idx === 0,
      isAccepting,
      mergedFrom: [...group].sort((a, b) => a - b),
      nfaStates: Array.from(nfaSet).sort((a, b) => a - b),
    };
  });

  // Build delta map and group parallel symbol edges between the same (from, to) pair
  const delta: Record<string, Record<number, string>> = {};
  const grouped = new Map<string, { from: string; to: string; symbolIds: number[] }>();
  let minRawEdgeCount = 0;

  for (const state of states) {
    delta[state.id] = {};
    const rep = state.mergedFrom[0];
    for (let symId = 0; symId < alphabet.length; symId++) {
      const targetRaw = rawDelta[rep][symId];
      if (targetRaw === -1) continue;
      const targetMinIdx = partToMinIdx.get(partOf[targetRaw])!;
      const targetId = `q${targetMinIdx}`;
      delta[state.id][symId] = targetId;
      minRawEdgeCount++;

      const key = `${state.id}->${targetId}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = { from: state.id, to: targetId, symbolIds: [] };
        grouped.set(key, entry);
      }
      entry.symbolIds.push(symId);
    }
  }

  const transitions: MinDFATransition[] = [];
  for (const entry of grouped.values()) {
    const combinedRanges = normalizeRanges(
      entry.symbolIds.flatMap((id) => alphabet[id].ranges)
    );
    transitions.push({
      from: entry.from,
      to: entry.to,
      symbolIds: entry.symbolIds,
      label: formatRangesLabel(combinedRanges),
    });
  }

  const acceptStates = states.filter((s) => s.isAccepting).map((s) => s.id);

  return {
    regex,
    alphabet,
    states,
    startState: 'q0',
    acceptStates,
    transitions,
    delta,
    pipeline: {
      nfa,
      rawDfa,
      nfaStates: nfa.states.length,
      nfaTransitions: nfa.transitions.length,
      rawDfaStates: rawDfa.states.length,
      rawDfaTransitions: rawDfa.transitions.length,
      minDfaStates: states.length,
      minDfaTransitions: minRawEdgeCount,
    },
  };
}

/**
 * End-to-end compilation: RE -> NFA (Thompson) -> DFA (subset) -> Minimized DFA.
 */
export function compileRegexToMinDFA(regex: string): MinimizedDFA {
  const nfa = buildNFAFromRegex(regex);
  const rawDfa = nfaToDfa(nfa);
  return minimizeDfa(regex, nfa, rawDfa);
}

// ============================================================================
// 6. Character-by-Character Simulation
// ============================================================================

export function findSymbolIdForChar(dfa: MinimizedDFA, ch: string): number | null {
  const cp = ch.codePointAt(0) ?? ch.charCodeAt(0);
  for (const sym of dfa.alphabet) {
    for (const r of sym.ranges) {
      if (cp >= r.start && cp <= r.end) return sym.id;
    }
  }
  return null;
}

export function simulateMinDfa(dfa: MinimizedDFA, input: string): SimulationResult {
  const chars = Array.from(input);
  let current = dfa.startState;
  const steps: SimulationStep[] = [];
  const acceptSet = new Set(dfa.acceptStates);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const charDisplay = formatCodePoint(ch.codePointAt(0) ?? ch.charCodeAt(0));
    const symId = findSymbolIdForChar(dfa, ch);

    if (symId === null) {
      const reason = `Character '${charDisplay}' is not in the accepted alphabet at ${current}.`;
      steps.push({
        stepIndex: i,
        char: ch,
        charDisplay,
        fromState: current,
        toState: null,
        symbolId: null,
        edgeLabel: null,
        isError: true,
        reason,
      });
      return {
        input,
        accepted: false,
        finalState: current,
        steps,
        rejectionReason: reason,
      };
    }

    const nextState = dfa.delta[current]?.[symId];
    if (nextState === undefined) {
      const reason = `No transition from ${current} on '${charDisplay}'.`;
      steps.push({
        stepIndex: i,
        char: ch,
        charDisplay,
        fromState: current,
        toState: null,
        symbolId: symId,
        edgeLabel: dfa.alphabet[symId].label,
        isError: true,
        reason,
      });
      return {
        input,
        accepted: false,
        finalState: current,
        steps,
        rejectionReason: reason,
      };
    }

    const edge = dfa.transitions.find(
      (t) => t.from === current && t.to === nextState
    );
    steps.push({
      stepIndex: i,
      char: ch,
      charDisplay,
      fromState: current,
      toState: nextState,
      symbolId: symId,
      edgeLabel: edge?.label ?? dfa.alphabet[symId].label,
      isError: false,
      reason: `δ(${current}, '${charDisplay}') = ${nextState}`,
    });
    current = nextState;
  }

  const accepted = acceptSet.has(current);
  return {
    input,
    accepted,
    finalState: current,
    steps,
    rejectionReason: accepted
      ? null
      : `Ended in non-accepting state ${current}.`,
  };
}
