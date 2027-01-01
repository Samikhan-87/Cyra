import { computeFirstOfSequence } from '../firstFollowCalculator';
import { EOF_SYMBOL, isEpsilonRhs } from '../grammarModel';
import type {
  AutomatonData,
  AutomatonState,
  AutomatonTransition,
  FirstFollowResult,
  Grammar,
  LALRMergeInfo,
  LRItem,
} from '../types';

const MAX_LR_STATES = 2500;

function itemCoreKey(prodId: number, dot: number): string {
  return `${prodId}:${dot}`;
}

function effectiveRhs(rhs: string[]): string[] {
  return isEpsilonRhs(rhs) ? [] : rhs;
}

function lr0Signature(items: LRItem[]): string {
  return items
    .map((it) => itemCoreKey(it.prodId, it.dot))
    .sort()
    .join('|');
}

function lr1Signature(items: LRItem[]): string {
  return items
    .map((it) => `${itemCoreKey(it.prodId, it.dot)}[${(it.lookaheads ?? []).slice().sort().join(',')}]`)
    .sort()
    .join('|');
}

export function closureLR0(kernelItems: LRItem[], augGrammar: Grammar): LRItem[] {
  const ntSet = new Set(augGrammar.nonTerminals);
  const map = new Map<string, LRItem>();
  const queue: LRItem[] = [];

  for (const it of kernelItems) {
    const key = itemCoreKey(it.prodId, it.dot);
    if (!map.has(key)) {
      const clone = { ...it, rhs: [...it.rhs] };
      map.set(key, clone);
      queue.push(clone);
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const eff = effectiveRhs(cur.rhs);
    if (cur.dot >= eff.length) continue;
    const nextSym = eff[cur.dot];
    if (!ntSet.has(nextSym)) continue;

    for (const prod of augGrammar.productions) {
      if (prod.lhs !== nextSym) continue;
      const key = itemCoreKey(prod.id, 0);
      if (!map.has(key)) {
        const added: LRItem = {
          prodId: prod.id,
          lhs: prod.lhs,
          rhs: [...prod.rhs],
          dot: 0,
          isKernel: false,
        };
        map.set(key, added);
        queue.push(added);
      }
    }
  }

  return Array.from(map.values());
}

export function gotoLR0(
  items: LRItem[],
  symbol: string,
  augGrammar: Grammar
): LRItem[] {
  const moved: LRItem[] = [];
  for (const it of items) {
    const eff = effectiveRhs(it.rhs);
    if (it.dot < eff.length && eff[it.dot] === symbol) {
      moved.push({
        prodId: it.prodId,
        lhs: it.lhs,
        rhs: [...it.rhs],
        dot: it.dot + 1,
        isKernel: true,
      });
    }
  }
  if (moved.length === 0) return [];
  return closureLR0(moved, augGrammar);
}

export function buildLR0Automaton(
  augGrammar: Grammar,
  activeStateId?: string,
  activeEdgeId?: string
): AutomatonData {
  const startProd = augGrammar.productions[0];
  const initialKernel: LRItem[] = [
    {
      prodId: startProd.id,
      lhs: startProd.lhs,
      rhs: [...startProd.rhs],
      dot: 0,
      isKernel: true,
    },
  ];

  const states: AutomatonState[] = [];
  const transitions: AutomatonTransition[] = [];
  const sigToStateId = new Map<string, string>();
  const ntSet = new Set(augGrammar.nonTerminals);
  let truncated = false;

  const addState = (items: LRItem[]): AutomatonState => {
    const idx = states.length;
    const id = `I${idx}`;
    const isAccept = items.some(
      (it) => it.prodId === 0 && it.dot >= effectiveRhs(it.rhs).length
    );
    const st: AutomatonState = {
      id,
      index: idx,
      label: id,
      items,
      isStart: idx === 0,
      isAccept,
    };
    states.push(st);
    sigToStateId.set(lr0Signature(items), id);
    return st;
  };

  addState(closureLR0(initialKernel, augGrammar));

  const allSymbols = [...augGrammar.terminals, ...augGrammar.nonTerminals.filter((n) => n !== augGrammar.startSymbol)];

  for (let i = 0; i < states.length; i++) {
    if (states.length >= MAX_LR_STATES) {
      truncated = true;
      break;
    }
    const cur = states[i];
    for (const sym of allSymbols) {
      const nextItems = gotoLR0(cur.items, sym, augGrammar);
      if (nextItems.length === 0) continue;
      const sig = lr0Signature(nextItems);
      let targetId = sigToStateId.get(sig);
      if (!targetId) {
        if (states.length >= MAX_LR_STATES) {
          truncated = true;
          break;
        }
        targetId = addState(nextItems).id;
      }
      transitions.push({
        id: `${cur.id}->${targetId}:${sym}`,
        from: cur.id,
        to: targetId,
        symbol: sym,
        kind: ntSet.has(sym) ? 'goto' : 'shift',
      });
    }
  }

  const initialFocus = !activeStateId && states.length > 45 ? states[0]?.id : undefined;

  return {
    states,
    transitions,
    truncated,
    dot: generateLRAutomatonDot(
      states,
      transitions,
      false,
      activeStateId,
      activeEdgeId,
      initialFocus
    ),
  };
}

export function closureLR1(
  kernelItems: LRItem[],
  augGrammar: Grammar,
  ff: FirstFollowResult
): LRItem[] {
  const ntSet = new Set(augGrammar.nonTerminals);
  const byCore = new Map<string, { item: LRItem; la: Set<string> }>();
  const queue: string[] = [];
  const inQueue = new Set<string>();

  const upsert = (item: LRItem, lookaheads: string[]) => {
    const key = itemCoreKey(item.prodId, item.dot);
    let entry = byCore.get(key);
    if (!entry) {
      entry = {
        item: { ...item, rhs: [...item.rhs], lookaheads: [] },
        la: new Set<string>(),
      };
      byCore.set(key, entry);
    }
    let added = false;
    for (const l of lookaheads) {
      if (!entry.la.has(l)) {
        entry.la.add(l);
        added = true;
      }
    }
    if (added && !inQueue.has(key)) {
      queue.push(key);
      inQueue.add(key);
    }
  };

  for (const it of kernelItems) {
    upsert(it, it.lookaheads ?? [EOF_SYMBOL]);
  }

  while (queue.length > 0) {
    const key = queue.shift()!;
    inQueue.delete(key);
    const { item, la } = byCore.get(key)!;
    const eff = effectiveRhs(item.rhs);
    if (item.dot >= eff.length) continue;

    const B = eff[item.dot];
    if (!ntSet.has(B)) continue;

    const beta = eff.slice(item.dot + 1);
    const { firstSet, derivesEpsilon } = computeFirstOfSequence(
      beta,
      ff.first,
      ff.nullable,
      ntSet
    );

    const propagated = new Set<string>(firstSet);
    if (derivesEpsilon) {
      for (const a of la) propagated.add(a);
    }
    const laList = Array.from(propagated);

    for (const prod of augGrammar.productions) {
      if (prod.lhs !== B) continue;
      upsert(
        {
          prodId: prod.id,
          lhs: prod.lhs,
          rhs: [...prod.rhs],
          dot: 0,
          isKernel: false,
        },
        laList
      );
    }
  }

  return Array.from(byCore.values()).map(({ item, la }) => ({
    ...item,
    lookaheads: Array.from(la).sort(),
  }));
}

export function gotoLR1(
  items: LRItem[],
  symbol: string,
  augGrammar: Grammar,
  ff: FirstFollowResult
): LRItem[] {
  const moved: LRItem[] = [];
  for (const it of items) {
    const eff = effectiveRhs(it.rhs);
    if (it.dot < eff.length && eff[it.dot] === symbol) {
      moved.push({
        prodId: it.prodId,
        lhs: it.lhs,
        rhs: [...it.rhs],
        dot: it.dot + 1,
        lookaheads: [...(it.lookaheads ?? [])],
        isKernel: true,
      });
    }
  }
  if (moved.length === 0) return [];
  return closureLR1(moved, augGrammar, ff);
}

export function buildCLR1Automaton(
  augGrammar: Grammar,
  ff: FirstFollowResult,
  activeStateId?: string,
  activeEdgeId?: string
): AutomatonData {
  const startProd = augGrammar.productions[0];
  const initialKernel: LRItem[] = [
    {
      prodId: startProd.id,
      lhs: startProd.lhs,
      rhs: [...startProd.rhs],
      dot: 0,
      lookaheads: [EOF_SYMBOL],
      isKernel: true,
    },
  ];

  const states: AutomatonState[] = [];
  const transitions: AutomatonTransition[] = [];
  const sigToStateId = new Map<string, string>();
  const ntSet = new Set(augGrammar.nonTerminals);
  let truncated = false;

  const addState = (items: LRItem[]): AutomatonState => {
    const idx = states.length;
    const id = `I${idx}`;
    const isAccept = items.some(
      (it) =>
        it.prodId === 0 &&
        it.dot >= effectiveRhs(it.rhs).length &&
        (it.lookaheads ?? []).includes(EOF_SYMBOL)
    );
    const st: AutomatonState = {
      id,
      index: idx,
      label: id,
      items,
      isStart: idx === 0,
      isAccept,
    };
    states.push(st);
    sigToStateId.set(lr1Signature(items), id);
    return st;
  };

  addState(closureLR1(initialKernel, augGrammar, ff));
  const allSymbols = [
    ...augGrammar.terminals,
    ...augGrammar.nonTerminals.filter((n) => n !== augGrammar.startSymbol),
  ];

  for (let i = 0; i < states.length; i++) {
    if (states.length >= MAX_LR_STATES) {
      truncated = true;
      break;
    }
    const cur = states[i];
    for (const sym of allSymbols) {
      const nextItems = gotoLR1(cur.items, sym, augGrammar, ff);
      if (nextItems.length === 0) continue;
      const sig = lr1Signature(nextItems);
      let targetId = sigToStateId.get(sig);
      if (!targetId) {
        if (states.length >= MAX_LR_STATES) {
          truncated = true;
          break;
        }
        targetId = addState(nextItems).id;
      }
      transitions.push({
        id: `${cur.id}->${targetId}:${sym}`,
        from: cur.id,
        to: targetId,
        symbol: sym,
        kind: ntSet.has(sym) ? 'goto' : 'shift',
      });
    }
  }

  const initialFocus = !activeStateId && states.length > 45 ? states[0]?.id : undefined;

  return {
    states,
    transitions,
    truncated,
    dot: generateLRAutomatonDot(
      states,
      transitions,
      true,
      activeStateId,
      activeEdgeId,
      initialFocus
    ),
  };
}

export function buildLALR1Automaton(
  augGrammar: Grammar,
  ff: FirstFollowResult,
  activeStateId?: string,
  activeEdgeId?: string
): AutomatonData {
  const clr = buildCLR1Automaton(augGrammar, ff);
  const coreGroups = new Map<string, AutomatonState[]>();

  for (const st of clr.states) {
    const coreSig = lr0Signature(st.items);
    if (!coreGroups.has(coreSig)) coreGroups.set(coreSig, []);
    coreGroups.get(coreSig)!.push(st);
  }

  const clrToLalr = new Map<string, string>();
  const lalrStates: AutomatonState[] = [];
  const lalrMerges: LALRMergeInfo[] = [];

  let idx = 0;
  for (const [coreSig, group] of coreGroups.entries()) {
    const id = `L${idx}`;
    const mergedFrom = group.map((g) => g.id);
    for (const g of group) {
      clrToLalr.set(g.id, id);
    }

    // Merge lookaheads per core item
    const itemMap = new Map<string, LRItem>();
    for (const g of group) {
      for (const it of g.items) {
        const key = itemCoreKey(it.prodId, it.dot);
        const existing = itemMap.get(key);
        if (!existing) {
          itemMap.set(key, {
            ...it,
            rhs: [...it.rhs],
            lookaheads: [...(it.lookaheads ?? [])],
          });
        } else {
          const laSet = new Set([...(existing.lookaheads ?? []), ...(it.lookaheads ?? [])]);
          existing.lookaheads = Array.from(laSet).sort();
        }
      }
    }

    const mergedItems = Array.from(itemMap.values());
    const isMerged = group.length > 1;
    const isStart = group.some((g) => g.isStart);
    const isAccept = group.some((g) => g.isAccept);

    lalrStates.push({
      id,
      index: idx,
      label: isMerged ? `${id} (Merged ${mergedFrom.join('+')})` : `${id} (${mergedFrom[0]})`,
      items: mergedItems,
      isStart,
      isAccept,
      isMerged,
      mergedFrom,
    });

    const combinedLA = Array.from(
      new Set(mergedItems.flatMap((it) => it.lookaheads ?? []))
    ).sort();

    lalrMerges.push({
      lalrStateId: id,
      clrStateIds: mergedFrom,
      coreSignature: coreSig,
      combinedLookaheads: combinedLA,
      reason: isMerged
        ? `Merged CLR(1) states ${mergedFrom.join(', ')} because they share identical LR(0) core items.`
        : `Single CLR(1) state ${mergedFrom[0]} has a unique LR(0) core.`,
    });

    idx++;
  }

  // Deduplicate rewired transitions
  const trMap = new Map<string, AutomatonTransition>();
  for (const tr of clr.transitions) {
    const from = clrToLalr.get(tr.from)!;
    const to = clrToLalr.get(tr.to)!;
    const id = `${from}->${to}:${tr.symbol}`;
    if (!trMap.has(id)) {
      trMap.set(id, {
        id,
        from,
        to,
        symbol: tr.symbol,
        kind: tr.kind,
      });
    }
  }

  const lalrTransitions = Array.from(trMap.values());

  const initialFocus = !activeStateId && lalrStates.length > 45 ? lalrStates[0]?.id : undefined;

  return {
    states: lalrStates,
    transitions: lalrTransitions,
    lalrMerges,
    truncated: clr.truncated,
    dot: generateLRAutomatonDot(
      lalrStates,
      lalrTransitions,
      true,
      activeStateId,
      activeEdgeId,
      initialFocus
    ),
  };
}

function escapeDot(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function wrapLongItemLine(line: string, maxLen = 62): string[] {
  if (line.length <= maxLen) return [line];
  const commaIdx = line.indexOf(' , ');
  if (commaIdx > 0) {
    const prodPart = line.slice(0, commaIdx);
    const laPart = line.slice(commaIdx + 3);
    const tokens = laPart.split('/');
    const wrapped: string[] = [prodPart];
    let cur = '  , ';
    for (let i = 0; i < tokens.length; i++) {
      const seg = i === 0 ? tokens[i] : `/${tokens[i]}`;
      if (cur.length + seg.length > maxLen && cur.length > 4) {
        wrapped.push(cur);
        cur = `    ${tokens[i]}`;
      } else {
        cur += seg;
      }
    }
    if (cur.trim().length > 0) wrapped.push(cur);
    return wrapped;
  }
  return [line];
}

function formatMultilineDotLabel(header: string, itemLines: string[]): string {
  const escapedHeader = escapeDot(header);
  if (itemLines.length === 0) return escapedHeader;
  const escapedItems = itemLines.map((l) => escapeDot(l));
  return `${escapedHeader}\\n${escapedItems.join('\\l')}\\l`;
}

function formatItemLine(it: LRItem, includeLookahead: boolean): string {
  const eff = effectiveRhs(it.rhs);
  const parts = [...eff];
  parts.splice(it.dot, 0, '•');
  const base = `${it.lhs} → ${parts.join(' ')}`;
  if (includeLookahead && it.lookaheads && it.lookaheads.length > 0) {
    return `${base} , ${it.lookaheads.join('/')}`;
  }
  return base;
}

export function generateLRAutomatonDot(
  states: AutomatonState[],
  transitions: AutomatonTransition[],
  includeLookahead: boolean,
  activeStateId?: string,
  activeEdgeId?: string,
  focusStateId?: string | 'ALL'
): string {
  const isFocused = Boolean(focusStateId && focusStateId !== 'ALL');
  const isCompactFull = !isFocused && states.length > 35;

  const visibleStateIds = new Set<string>();
  let visibleTransitions: AutomatonTransition[];

  if (isFocused && focusStateId) {
    visibleTransitions = transitions.filter(
      (tr) => tr.from === focusStateId || tr.to === focusStateId
    );
    visibleStateIds.add(focusStateId);
    for (const tr of visibleTransitions) {
      visibleStateIds.add(tr.from);
      visibleStateIds.add(tr.to);
    }
  } else {
    for (const st of states) visibleStateIds.add(st.id);
    visibleTransitions = transitions;
  }

  const visibleStates = states.filter((st) => visibleStateIds.has(st.id));

  const lines: string[] = [
    'digraph LR_Automaton {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.45";',
    `  nodesep="${isFocused ? '0.65' : isCompactFull ? '0.35' : '0.55'}";`,
    `  ranksep="${isFocused ? '1.05' : isCompactFull ? '0.6' : '0.9'}";`,
    `  splines=${isCompactFull ? 'false' : 'true'};`,
    '  dpi=96;',
    '  node [fontname="Courier", fontsize=10.5, style="filled,rounded", penwidth=2.0, margin="0.28,0.18"];',
    '  edge [fontname="Courier", fontsize=10, arrowsize=0.88, penwidth=1.8];',
    '  __start [shape=point, width=0.2, color="#A79BFF", fillcolor="#A79BFF"];',
  ];

  if (states[0] && visibleStateIds.has(states[0].id)) {
    lines.push(`  __start -> "${escapeDot(states[0].id)}" [color="#A79BFF", penwidth=2.6];`);
  }

  for (const st of visibleStates) {
    const active = st.id === activeStateId;
    const isFocusTarget = isFocused && st.id === focusStateId;
    const header =
      st.mergedFrom && st.mergedFrom.length > 1
        ? `${st.id} [Merged: ${st.mergedFrom.join('+')}]`
        : st.id;

    let label: string;
    if (isCompactFull) {
      label = `${escapeDot(header)}\\n(${st.items.length} items)`;
    } else {
      const limit = isFocusTarget ? 30 : isFocused ? 8 : 12;
      const itemLines: string[] = [];
      const slice = st.items.slice(0, limit);
      for (const it of slice) {
        itemLines.push(...wrapLongItemLine(formatItemLine(it, includeLookahead), 62));
      }
      if (st.items.length > limit) {
        itemLines.push(`... +${st.items.length - limit} more`);
      }
      label = formatMultilineDotLabel(header, itemLines);
    }

    let fillcolor = '#141726';
    let color = '#64748B';
    let fontcolor = '#E2E8F0';
    let peripheries = 1;
    let penwidth = 2.0;

    if (st.isStart) {
      fillcolor = '#231F54';
      color = '#A79BFF';
      fontcolor = '#FFFFFF';
      penwidth = 2.4;
    }
    if (st.isMerged) {
      fillcolor = '#211942';
      color = '#C084FC';
      fontcolor = '#F3E8FF';
      penwidth = 2.4;
    }
    if (st.isAccept) {
      peripheries = 2;
      fillcolor = '#064E3B';
      color = '#34D399';
      fontcolor = '#ECFDF5';
      penwidth = 2.5;
    }
    if (isFocusTarget) {
      fillcolor = '#1E1B4B';
      color = '#A79BFF';
      fontcolor = '#FFFFFF';
      penwidth = 3.0;
    }
    if (active) {
      fillcolor = '#3B1D0A';
      color = '#F59E0B';
      fontcolor = '#FEF3C7';
      penwidth = 3.0;
    }

    lines.push(
      `  "${escapeDot(st.id)}" [shape=box, peripheries=${peripheries}, label="${label}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${penwidth}];`
    );
  }

  for (const tr of visibleTransitions) {
    const active = tr.id === activeEdgeId;
    const isGoto = tr.kind === 'goto';
    const color = active ? '#F59E0B' : isGoto ? '#C084FC' : '#38BDF8';
    const fontcolor = active ? '#FEF3C7' : isGoto ? '#E9D5FF' : '#E0F2FE';
    const style = isGoto ? 'dashed' : 'solid';
    lines.push(
      `  "${escapeDot(tr.from)}" -> "${escapeDot(tr.to)}" [label="  ${escapeDot(tr.symbol)}  ", color="${color}", fontcolor="${fontcolor}", style=${style}, penwidth=${active ? 2.9 : 1.9}];`
    );
  }

  lines.push('}');
  return lines.join('\n');
}
