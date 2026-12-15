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

function escapeDot(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function generateParseTreeDot(
  root: ParseTreeNode | null,
  activeNodeId?: string
): string {
  if (!root) {
    return [
      'digraph ParseTree {',
      '  bgcolor="transparent";',
      '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=11];',
      '  empty [label="No parse tree generated", shape=box, style="rounded,filled", fillcolor="#141420", color="#334155", fontcolor="#94A3B8"];',
      '}',
    ].join('\n');
  }

  const lines: string[] = [
    'digraph ParseTree {',
    '  rankdir=TB;',
    '  bgcolor="transparent";',
    '  pad="0.3";',
    '  nodesep="0.35";',
    '  ranksep="0.5";',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=10, style="filled,rounded", penwidth=1.4];',
    '  edge [color="#475569", arrowsize=0.7];',
  ];

  const visit = (node: ParseTreeNode) => {
    const isActive = node.id === activeNodeId;
    let shape = 'box';
    let fillcolor = '#141522';
    let color = '#8B7CFF';
    let fontcolor = '#E2E8F0';
    let label = node.symbol;

    if (node.kind === 'terminal') {
      shape = 'ellipse';
      fillcolor = '#0B2538';
      color = '#38BDF8';
      fontcolor = '#E0F2FE';
      if (node.lexeme && node.lexeme !== node.symbol) {
        label = `${node.symbol}\\n"${node.lexeme}"`;
      }
    } else if (node.kind === 'epsilon') {
      shape = 'diamond';
      fillcolor = '#181822';
      color = '#64748B';
      fontcolor = '#94A3B8';
      label = 'ε';
    }

    if (isActive) {
      fillcolor = '#2E1065';
      color = '#F59E0B';
      fontcolor = '#FEF3C7';
    }

    lines.push(
      `  "${escapeDot(node.id)}" [shape=${shape}, label="${escapeDot(label)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${isActive ? 2.4 : 1.4}];`
    );

    for (const child of node.children) {
      visit(child);
      lines.push(`  "${escapeDot(node.id)}" -> "${escapeDot(child.id)}";`);
    }
  };

  visit(root);
  lines.push('}');
  return lines.join('\n');
}
