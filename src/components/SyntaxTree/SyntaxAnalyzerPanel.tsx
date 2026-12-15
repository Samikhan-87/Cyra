import { useState } from 'react';
import { ChevronDown, ChevronRight, AlertCircle, CheckCircle2, BookOpen } from 'lucide-react';
import type { ASTNode } from '../../compiler/parser/AST';
import { CYRA_EBNF_GRAMMAR } from '../../compiler/parser/Grammar';
import type { ParserResult } from '../../compiler/parser/Parser';

interface SyntaxAnalyzerPanelProps {
  parser: ParserResult | null;
  blocked: boolean;
  onJumpToLine: (line: number, column: number) => void;
}

function getChildNodes(node: ASTNode): { label: string; node: ASTNode }[] {
  switch (node.kind) {
    case 'Program':
      return node.modules.map((m, i) => ({ label: `Module[${i}]`, node: m }));
    case 'Module':
      return node.body.map((s, i) => ({ label: `Stmt[${i}]`, node: s }));
    case 'Block':
      return node.statements.map((s, i) => ({ label: `Stmt[${i}]`, node: s }));
    case 'VariableDeclaration':
      return node.initializer ? [{ label: 'Initializer', node: node.initializer }] : [];
    case 'FunctionDeclaration':
      return [{ label: 'Body', node: node.body }];
    case 'GuardStatement': {
      const children: { label: string; node: ASTNode }[] = [
        { label: 'Condition', node: node.condition },
        { label: 'GuardBlock', node: node.guardBlock },
      ];
      if (node.fallbackBlock) {
        children.push({ label: 'FallbackBlock', node: node.fallbackBlock });
      }
      return children;
    }
    case 'WhileStatement':
      return [
        { label: 'Condition', node: node.condition },
        { label: 'Body', node: node.body },
      ];
    case 'ForStatement': {
      const children: { label: string; node: ASTNode }[] = [];
      if (node.initializer) children.push({ label: 'Init', node: node.initializer });
      if (node.condition) children.push({ label: 'Condition', node: node.condition });
      if (node.update) children.push({ label: 'Update', node: node.update });
      children.push({ label: 'Body', node: node.body });
      return children;
    }
    case 'ExpressionStatement':
      return [{ label: 'Expr', node: node.expression }];
    case 'BinaryExpression':
      return [
        { label: 'Left', node: node.left },
        { label: 'Right', node: node.right },
      ];
    case 'UnaryExpression':
      return [{ label: 'Operand', node: node.operand }];
    case 'UpdateExpression':
      return [{ label: 'Operand', node: node.operand }];
    case 'AssignmentExpression':
      return [{ label: 'Value', node: node.value }];
    case 'GroupingExpression':
      return [{ label: 'Inner', node: node.expression }];
    case 'CallExpression':
      return node.args.map((a, i) => ({ label: `Arg[${i}]`, node: a }));
    default:
      return [];
  }
}

function getNodeSummary(node: ASTNode): string {
  switch (node.kind) {
    case 'Module':
      return `${node.name} (${node.body.length} statements)`;
    case 'VariableDeclaration':
      return `${node.dataType} ${node.name}`;
    case 'FunctionDeclaration':
      return `${node.returnType} ${node.name}(${node.params.map((p) => `${p.dataType} ${p.name}`).join(', ')})`;
    case 'BinaryExpression':
      return `op: "${node.operator}"`;
    case 'UnaryExpression':
      return `op: "${node.operator}"`;
    case 'UpdateExpression':
      return `${node.prefix ? 'pre' : 'post'} ${node.operator}`;
    case 'AssignmentExpression':
      return `${node.target} ${node.operator}`;
    case 'CallExpression':
      return `${node.callee}()${node.isBuiltin ? ' [builtin]' : ''}`;
    case 'Identifier':
      return node.name;
    case 'Literal':
      return `${node.valueType}: ${node.raw}`;
    default:
      return '';
  }
}

function ASTTreeNode({
  label,
  node,
  depth = 0,
  onJumpToLine,
}: {
  label?: string;
  node: ASTNode;
  depth?: number;
  onJumpToLine: (line: number, column: number) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 3);
  const children = getChildNodes(node);
  const hasChildren = children.length > 0;
  const summary = getNodeSummary(node);

  return (
    <div className="font-mono text-xs select-none">
      <div
        onClick={() => {
          if (hasChildren) setExpanded(!expanded);
          onJumpToLine(node.loc.line, node.loc.column);
        }}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        className="flex items-center gap-1.5 py-1 pr-3 hover:bg-white/[0.04] cursor-pointer rounded"
      >
        {hasChildren ? (
          expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )
        ) : (
          <span className="w-3.5 shrink-0" />
        )}

        {label && <span className="text-slate-500 text-[11px]">{label}:</span>}
        <span className="text-[#38BDF8] font-semibold">{node.kind}</span>
        {summary && <span className="text-slate-300 truncate">{summary}</span>}
        <span className="ml-auto text-[10px] text-slate-500 shrink-0">
          L{node.loc.line}:{node.loc.column}
        </span>
      </div>

      {hasChildren && expanded && (
        <div className="border-l border-white/[0.06] ml-4">
          {children.map((c, idx) => (
            <ASTTreeNode
              key={`${c.label}-${idx}`}
              label={c.label}
              node={c.node}
              depth={depth + 1}
              onJumpToLine={onJumpToLine}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function SyntaxAnalyzerPanel({ parser, blocked, onJumpToLine }: SyntaxAnalyzerPanelProps) {
  const [tab, setTab] = useState<'ast' | 'grammar'>('ast');

  if (blocked || !parser) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-400 p-6 text-center">
        <AlertCircle className="w-8 h-8 text-amber-400 mb-2" />
        <p className="text-sm font-medium text-slate-200">Syntax Analysis Blocked</p>
        <p className="text-xs text-slate-400 mt-1">
          Resolve lexical errors first so a valid token stream can be parsed.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0B1020]">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setTab('ast')}
            className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
              tab === 'ast'
                ? 'bg-[#8B7CFF]/20 text-white border border-[#8B7CFF]/40'
                : 'ide-glass-btn text-slate-300'
            }`}
          >
            Abstract Syntax Tree ({parser.nodeCount} nodes)
          </button>
          <button
            onClick={() => setTab('grammar')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
              tab === 'grammar'
                ? 'bg-[#38BDF8]/20 text-white border border-[#38BDF8]/40'
                : 'ide-glass-btn text-slate-300'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>CYRA EBNF Grammar</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          {parser.errors.length === 0 ? (
            <span className="flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> Valid Syntax
            </span>
          ) : (
            <span className="flex items-center gap-1 text-red-400">
              <AlertCircle className="w-3.5 h-3.5" /> {parser.errors.length} Syntax Error(s)
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-2">
        {tab === 'ast' ? (
          parser.ast ? (
            <ASTTreeNode node={parser.ast} onJumpToLine={onJumpToLine} />
          ) : (
            <div className="p-4 text-xs text-slate-500">No AST generated.</div>
          )
        ) : (
          <div className="space-y-1.5 p-1">
            {CYRA_EBNF_GRAMMAR.map((rule) => {
              const matched = parser.rulesApplied.includes(rule.nonTerminal);
              return (
                <div
                  key={rule.nonTerminal}
                  className={`p-2.5 rounded border font-mono text-xs ${
                    matched
                      ? 'bg-[#38BDF8]/5 border-[#38BDF8]/25'
                      : 'bg-[#111827]/50 border-white/[0.06] opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[#A79BFF] font-semibold">{rule.nonTerminal}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded ${
                        matched
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {matched ? 'MATCHED' : 'UNUSED'}
                    </span>
                  </div>
                  <div className="text-slate-200 break-words">→ {rule.production}</div>
                  <div className="text-[11px] font-sans text-slate-400 mt-1">{rule.description}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
