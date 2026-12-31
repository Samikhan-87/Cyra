import type { ParseTreeNode } from './types';

export function cloneTree(node: ParseTreeNode | null): ParseTreeNode | null {
  if (!node) return null;
  return {
    ...node,
    children: node.children.map((c) => cloneTree(c)!),
  };
}

export function findAndReplaceNode(
  root: ParseTreeNode,
  targetId: string,
  updater: (node: ParseTreeNode) => ParseTreeNode
): ParseTreeNode {
  if (root.id === targetId) {
    return updater(root);
  }
  return {
    ...root,
    children: root.children.map((c) => findAndReplaceNode(c, targetId, updater)),
  };
}

export function countParseTreeNodes(node: ParseTreeNode | null): number {
  if (!node) return 0;
  let total = 1;
  for (const child of node.children) {
    total += countParseTreeNodes(child);
  }
  return total;
}

/**
 * Compacts verbose CFG parse trees (like right-factored StmtList / OrExpr / AddRest chains)
 * by pruning empty epsilon-only subtrees and collapsing redundant single-child non-terminal chains
 * while preserving every terminal, operator, branching construct, and declaration structure.
 */
export function compactParseTree(node: ParseTreeNode | null): ParseTreeNode | null {
  if (!node) return null;

  const compactInner = (cur: ParseTreeNode, isRoot: boolean): ParseTreeNode | null => {
    if (cur.kind === 'epsilon') {
      return null;
    }
    if (cur.kind === 'terminal') {
      return { ...cur, children: [] };
    }

    const nextChildren: ParseTreeNode[] = [];
    for (const child of cur.children) {
      const compacted = compactInner(child, false);
      if (compacted) nextChildren.push(compacted);
    }

    if (nextChildren.length === 0) {
      if (!isRoot) return null;
      return {
        ...cur,
        children: [{ id: `${cur.id}_eps`, symbol: 'ε', kind: 'epsilon', children: [] }],
      };
    }

    // Collapse pass-through single non-terminal wrapper chains (e.g. Expr -> OrExpr -> ... -> Primary)
    if (!isRoot && nextChildren.length === 1 && nextChildren[0].kind === 'non-terminal') {
      return nextChildren[0];
    }

    return {
      ...cur,
      children: nextChildren,
    };
  };

  return compactInner(node, true);
}

function escapeDot(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export interface ParseTreeDotOptions {
  compact?: boolean;
  maxNodes?: number;
}

export function generateParseTreeDot(
  root: ParseTreeNode | null,
  activeNodeId?: string,
  options?: ParseTreeDotOptions
): string {
  const workingRoot = options?.compact ? compactParseTree(root) : root;

  if (!workingRoot) {
    return [
      'digraph ParseTree {',
      '  bgcolor="transparent";',
      '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=11];',
      '  empty [label="No parse tree generated", shape=box, style="rounded,filled", fillcolor="#141420", color="#334155", fontcolor="#94A3B8"];',
      '}',
    ].join('\n');
  }

  const maxNodes = options?.maxNodes ?? (options?.compact ? 180 : 220);

  const lines: string[] = [
    'digraph ParseTree {',
    '  rankdir=TB;',
    '  bgcolor="transparent";',
    '  pad="0.35";',
    '  nodesep="0.35";',
    '  ranksep="0.5";',
    '  node [fontname="Courier", fontsize=10, style="filled,rounded", penwidth=1.4, margin="0.22,0.14"];',
    '  edge [color="#475569", arrowsize=0.7];',
  ];

  let emittedCount = 0;
  let overflowSeq = 1;

  const visit = (node: ParseTreeNode) => {
    emittedCount++;
    const isActive = node.id === activeNodeId;
    let shape = 'box';
    let fillcolor = '#141522';
    let color = '#8B7CFF';
    let fontcolor = '#E2E8F0';
    let dotLabel = escapeDot(node.symbol);

    if (node.kind === 'terminal') {
      shape = 'ellipse';
      fillcolor = '#0B2538';
      color = '#38BDF8';
      fontcolor = '#E0F2FE';
      if (node.lexeme && node.lexeme !== node.symbol) {
        dotLabel = `${escapeDot(node.symbol)}\\n"${escapeDot(node.lexeme)}"`;
      }
    } else if (node.kind === 'epsilon') {
      shape = 'diamond';
      fillcolor = '#181822';
      color = '#64748B';
      fontcolor = '#94A3B8';
      dotLabel = 'ε';
    }

    if (isActive) {
      fillcolor = '#2E1065';
      color = '#F59E0B';
      fontcolor = '#FEF3C7';
    }

    lines.push(
      `  "${escapeDot(node.id)}" [shape=${shape}, label="${dotLabel}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${isActive ? 2.4 : 1.4}];`
    );

    if (emittedCount >= maxNodes && node.children.length > 0) {
      let skippedCount = 0;
      for (const ch of node.children) {
        skippedCount += countParseTreeNodes(ch);
      }
      const badgeId = `overflow_${overflowSeq++}`;
      lines.push(
        `  "${badgeId}" [shape=note, label="+${skippedCount} more nodes\\n(see Tree Outline below)", fillcolor="#1E1B4B", color="#A79BFF", fontcolor="#D8D2FF", penwidth=1.4];`
      );
      lines.push(`  "${escapeDot(node.id)}" -> "${badgeId}";`);
      return;
    }

    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];
      if (emittedCount >= maxNodes) {
        let skippedCount = 0;
        for (let j = i; j < node.children.length; j++) {
          skippedCount += countParseTreeNodes(node.children[j]);
        }
        const badgeId = `overflow_${overflowSeq++}`;
        lines.push(
          `  "${badgeId}" [shape=note, label="+${skippedCount} more nodes\\n(see Tree Outline below)", fillcolor="#1E1B4B", color="#A79BFF", fontcolor="#D8D2FF", penwidth=1.4];`
        );
        lines.push(`  "${escapeDot(node.id)}" -> "${badgeId}";`);
        break;
      }
      visit(child);
      lines.push(`  "${escapeDot(node.id)}" -> "${escapeDot(child.id)}";`);
    }
  };

  visit(workingRoot);
  lines.push('}');
  return lines.join('\n');
}
