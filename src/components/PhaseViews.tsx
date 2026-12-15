import { useState } from 'react';
import { CheckCircle2, AlertCircle, ChevronDown, ChevronRight } from 'lucide-react';
import type { ASTNode } from '../compiler/parser/AST';
import { CYRA_EBNF_GRAMMAR } from '../compiler/parser/Grammar';
import type { CompilationResult } from '../compiler/pipeline/Compiler';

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
      if (node.fallbackBlock) children.push({ label: 'FallbackBlock', node: node.fallbackBlock });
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
      return `${node.name}`;
    case 'VariableDeclaration':
      return `${node.dataType} ${node.name}`;
    case 'FunctionDeclaration':
      return `${node.returnType} ${node.name}(${node.params.map((p) => `${p.dataType} ${p.name}`).join(', ')})`;
    case 'BinaryExpression':
      return `op: ${node.operator}`;
    case 'UnaryExpression':
      return `op: ${node.operator}`;
    case 'UpdateExpression':
      return `${node.operator}`;
    case 'AssignmentExpression':
      return `${node.target} ${node.operator}`;
    case 'CallExpression':
      return `${node.callee}()`;
    case 'Identifier':
      return node.name;
    case 'Literal':
      return `${node.raw}`;
    default:
      return '';
  }
}

function ASTNodeRow({ label, node, depth = 0 }: { label?: string; node: ASTNode; depth?: number }) {
  const [open, setOpen] = useState(depth < 3);
  const children = getChildNodes(node);
  const summary = getNodeSummary(node);

  return (
    <div className="font-mono text-xs">
      <div
        onClick={() => children.length > 0 && setOpen(!open)}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        className="flex items-center gap-1.5 py-1 pr-3 hover:bg-white/[0.03] rounded cursor-pointer"
      >
        {children.length > 0 ? (
          open ? (
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          )
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        {label && <span className="text-zinc-500">{label}:</span>}
        <span className="text-[#A79BFF] font-medium">{node.kind}</span>
        {summary && <span className="text-zinc-300">{summary}</span>}
        <span className="ml-auto text-[11px] text-zinc-600">Ln {node.loc.line}</span>
      </div>
      {children.length > 0 && open && (
        <div className="border-l border-white/[0.06] ml-4">
          {children.map((c, idx) => (
            <ASTNodeRow key={idx} label={c.label} node={c.node} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function SyntaxPhaseView({ compilation }: { compilation: CompilationResult | null }) {
  if (!compilation) {
    return <EmptyPhaseCard message="Click Tokenize & Generate DFA to run syntax analysis." />;
  }
  if (!compilation.parser) {
    return <EmptyPhaseCard message="Syntax analysis blocked due to lexical errors." isError />;
  }
  const { parser } = compilation;

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white">Abstract Syntax Tree (AST)</h3>
          <span className="text-xs text-zinc-400 font-mono">{parser.nodeCount} nodes</span>
        </div>
        {parser.ast ? (
          <div className="bg-[#0A0B10] border border-white/[0.07] rounded-xl p-3 max-h-[380px] overflow-auto">
            <ASTNodeRow node={parser.ast} />
          </div>
        ) : (
          <p className="text-xs text-zinc-500">No AST generated.</p>
        )}
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">Syntax Error Handler</h3>
        {parser.errors.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>No syntax errors detected. Grammar validated successfully.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {parser.errors.map((err) => (
              <div
                key={err.id}
                className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-mono text-red-300"
              >
                <div>
                  [{err.code}] Line {err.line}, Col {err.column}: {err.message}
                </div>
                {err.suggestion && <div className="text-zinc-400 mt-1">{err.suggestion}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">CYRA EBNF Grammar</h3>
        <div className="space-y-2 font-mono text-xs">
          {CYRA_EBNF_GRAMMAR.map((g) => {
            const matched = parser.rulesApplied.includes(g.nonTerminal);
            return (
              <div
                key={g.nonTerminal}
                className="flex items-start justify-between gap-4 py-2 border-b border-white/[0.06] last:border-0"
              >
                <div>
                  <span className="text-[#A79BFF] font-semibold">{g.nonTerminal}</span>
                  <span className="text-zinc-500"> → </span>
                  <span className="text-zinc-300">{g.production}</span>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full border shrink-0 ${
                    matched
                      ? 'border-emerald-500/30 text-emerald-400 bg-emerald-500/10'
                      : 'border-white/10 text-zinc-500'
                  }`}
                >
                  {matched ? 'MATCHED' : 'UNUSED'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SemanticPhaseView({ compilation }: { compilation: CompilationResult | null }) {
  if (!compilation) {
    return <EmptyPhaseCard message="Run analysis to perform semantic validation." />;
  }
  if (!compilation.semantic) {
    return <EmptyPhaseCard message="Semantic analysis blocked due to earlier errors." isError />;
  }
  const { semantic } = compilation;

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white">Semantic Validation</h3>
          <span className="text-xs font-mono text-zinc-400">
            {semantic.checksPerformed} checks performed
          </span>
        </div>
        {semantic.errors.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>All types, scopes, declarations, and function calls are semantically valid.</span>
          </div>
        ) : (
          <div className="space-y-2">
            {semantic.errors.map((err) => (
              <div
                key={err.id}
                className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-mono text-red-300"
              >
                <div>
                  [{err.code}] Line {err.line}, Col {err.column}: {err.message}
                </div>
                {err.suggestion && <div className="text-zinc-400 mt-1">{err.suggestion}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <SymbolTableCard compilation={compilation} />
    </div>
  );
}

export function SymbolTableCard({ compilation }: { compilation: CompilationResult | null }) {
  if (!compilation?.semantic) {
    return <EmptyPhaseCard message="Run analysis to inspect the symbol table." />;
  }
  const symbols = compilation.semantic.symbolTable;

  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white">Symbol Table</h3>
        <span className="text-xs text-zinc-400">{symbols.length} symbols</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-zinc-400">
              <th className="py-2.5 px-3 font-medium">Identifier</th>
              <th className="py-2.5 px-3 font-medium">Kind</th>
              <th className="py-2.5 px-3 font-medium">Data Type</th>
              <th className="py-2.5 px-3 font-medium">Scope</th>
              <th className="py-2.5 px-3 font-medium">Initial Value</th>
              <th className="py-2.5 px-3 font-medium">Line</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] font-mono">
            {symbols.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 px-3 text-zinc-500 font-sans">
                  No declarations found.
                </td>
              </tr>
            ) : (
              symbols.map((s) => (
                <tr key={s.id} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 px-3 text-white font-medium">{s.name}</td>
                  <td className="py-2.5 px-3 text-zinc-400">{s.kind}</td>
                  <td className="py-2.5 px-3 text-[#A79BFF]">{s.dataType}</td>
                  <td className="py-2.5 px-3 text-zinc-400">{s.scope}</td>
                  <td className="py-2.5 px-3 text-zinc-300">{s.initialValue}</td>
                  <td className="py-2.5 px-3 text-zinc-400">{s.line}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function IntermediatePhaseView({ compilation }: { compilation: CompilationResult | null }) {
  if (!compilation?.ir) {
    return <EmptyPhaseCard message="Complete semantic analysis to generate Three-Address Code (TAC)." />;
  }
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white">Three-Address Code (TAC)</h3>
        <span className="text-xs font-mono text-zinc-400">
          {compilation.ir.instructions.length} instructions · {compilation.ir.tempCount} temps
        </span>
      </div>
      <div className="bg-[#0A0B10] border border-white/[0.07] rounded-xl p-3 font-mono text-xs space-y-1 max-h-[460px] overflow-auto">
        {compilation.ir.instructions.map((inst) => (
          <div key={inst.index} className="flex items-center gap-3 py-0.5">
            <span className="w-7 text-right text-zinc-600">{inst.index}</span>
            <span className="text-zinc-200">{inst.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OptimizationPhaseView({ compilation }: { compilation: CompilationResult | null }) {
  if (!compilation?.optimizer) {
    return <EmptyPhaseCard message="Generate TAC first to run optimization passes." />;
  }
  const opt = compilation.optimizer;
  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white">Optimized Three-Address Code</h3>
          <span className="text-xs font-mono text-emerald-400">
            {opt.reductionPercent}% instruction reduction ({opt.optimizedInstructions.length} vs{' '}
            {opt.originalInstructions.length})
          </span>
        </div>
        <div className="bg-[#0A0B10] border border-white/[0.07] rounded-xl p-3 font-mono text-xs space-y-1 max-h-[340px] overflow-auto">
          {opt.optimizedInstructions.map((inst) => (
            <div key={inst.index} className="flex items-center gap-3 py-0.5">
              <span className="w-7 text-right text-zinc-600">{inst.index}</span>
              <span className="text-emerald-300">{inst.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">
          Applied Optimization Passes ({opt.logs.length})
        </h3>
        {opt.logs.length === 0 ? (
          <p className="text-xs text-zinc-500">No constant folding or dead code elimination needed.</p>
        ) : (
          <div className="space-y-2">
            {opt.logs.map((log, i) => (
              <div
                key={i}
                className="p-3 rounded-xl bg-[#0A0B10] border border-white/[0.06] text-xs font-mono"
              >
                <div className="text-[#A79BFF] font-semibold mb-1">{log.pass}</div>
                <div className="text-red-400 line-through">- {log.before}</div>
                <div className="text-emerald-400">+ {log.after}</div>
                <div className="font-sans text-zinc-400 mt-1">{log.reason}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function TargetPhaseView({ compilation }: { compilation: CompilationResult | null }) {
  if (!compilation?.target) {
    return <EmptyPhaseCard message="Complete optimization to generate target pseudo-assembly." />;
  }
  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white">Educational Pseudo-Assembly</h3>
          <span className="text-xs font-mono text-zinc-400">
            {compilation.target.instructions.length} instructions ·{' '}
            {compilation.target.registerCount} registers
          </span>
        </div>
        <div className="bg-[#0A0B10] border border-white/[0.07] rounded-xl p-3 font-mono text-xs space-y-1 max-h-[420px] overflow-auto">
          {compilation.target.instructions.map((inst) => (
            <div key={inst.index} className="flex items-center gap-3 py-0.5">
              <span className="w-7 text-right text-zinc-600">{inst.index}</span>
              <span className="text-zinc-100 min-w-[240px]">{inst.text}</span>
              {inst.comment && <span className="text-zinc-500">; {inst.comment}</span>}
            </div>
          ))}
        </div>
      </div>

      {compilation.execution && (
        <div className="glass-card rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-2">Program Execution Output</h3>
          <div className="bg-[#0A0B10] border border-white/[0.07] rounded-xl p-3 font-mono text-xs space-y-1">
            {compilation.execution.output.length > 0 ? (
              compilation.execution.output.map((line, i) => (
                <div key={i} className="text-emerald-300">
                  {line}
                </div>
              ))
            ) : (
              <div className="text-zinc-500">No emit() output.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyPhaseCard({ message, isError }: { message: string; isError?: boolean }) {
  return (
    <div className="glass-card rounded-2xl p-6 flex items-center gap-3 text-xs">
      {isError ? (
        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
      ) : (
        <AlertCircle className="w-4 h-4 text-zinc-500 shrink-0" />
      )}
      <span className={isError ? 'text-red-300' : 'text-zinc-400'}>{message}</span>
    </div>
  );
}
