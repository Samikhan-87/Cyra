import { AlertCircle, Cpu, Layers, Zap } from 'lucide-react';
import type { IRResult } from '../../compiler/intermediate/IRGenerator';
import type { OptimizerResult } from '../../compiler/optimizer/Optimizer';
import type { TargetCodeResult } from '../../compiler/target/TargetCodeGenerator';

export function IntermediateCodePanel({
  ir,
  blocked,
}: {
  ir: IRResult | null;
  blocked: boolean;
}) {
  if (blocked || !ir) {
    return (
      <BlockedState
        title="Intermediate Code Generation Blocked"
        message="Resolve earlier compiler errors to generate Three-Address Code (TAC)."
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0B1020]">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
          <Layers className="w-4 h-4 text-[#38BDF8]" />
          <span>Three-Address Code (TAC)</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
          <span>Instructions: {ir.instructions.length}</span>
          <span>Temps: {ir.tempCount}</span>
          <span>Labels: {ir.labelCount}</span>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 font-mono text-xs space-y-1">
        {ir.instructions.map((inst) => (
          <div
            key={inst.index}
            className="flex items-center gap-3 px-2.5 py-1 rounded hover:bg-white/[0.03]"
          >
            <span className="w-7 text-right text-slate-600 select-none">{inst.index}</span>
            <span className="w-20 text-[10px] px-1.5 py-0.5 rounded bg-white/[0.04] text-[#A79BFF] text-center">
              {inst.op}
            </span>
            <span
              className={
                inst.op === 'LABEL' || inst.op === 'FUNC_BEGIN'
                  ? 'text-[#38BDF8] font-semibold'
                  : 'text-slate-200'
              }
            >
              {inst.text}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OptimizerPanel({
  optimizer,
  blocked,
}: {
  optimizer: OptimizerResult | null;
  blocked: boolean;
}) {
  if (blocked || !optimizer) {
    return (
      <BlockedState
        title="Code Optimization Blocked"
        message="Generate valid Three-Address Code first to run optimization passes."
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0B1020]">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
          <Zap className="w-4 h-4 text-amber-400" />
          <span>Code Optimization Passes</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
          <span>Passes Applied: {optimizer.logs.length}</span>
          <span className="text-emerald-400">Size Reduction: {optimizer.reductionPercent}%</span>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
        {/* Before vs After */}
        <div className="flex flex-col min-h-0 overflow-hidden">
          <div className="px-3 py-1.5 bg-[#111827]/70 border-b border-white/[0.06] text-[11px] font-mono text-slate-400">
            Optimized TAC ({optimizer.optimizedInstructions.length} instructions, was{' '}
            {optimizer.originalInstructions.length})
          </div>
          <div className="flex-1 overflow-auto p-2.5 font-mono text-xs space-y-1">
            {optimizer.optimizedInstructions.map((inst) => (
              <div key={inst.index} className="flex items-center gap-2.5 px-2 py-0.5">
                <span className="w-6 text-right text-slate-600 select-none">{inst.index}</span>
                <span className="text-emerald-300/95">{inst.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Optimization Log */}
        <div className="flex flex-col min-h-0 overflow-hidden">
          <div className="px-3 py-1.5 bg-[#111827]/70 border-b border-white/[0.06] text-[11px] font-mono text-slate-400">
            Applied Transformations Log
          </div>
          <div className="flex-1 overflow-auto p-2.5 space-y-2">
            {optimizer.logs.length === 0 ? (
              <div className="text-xs text-slate-500 p-2">
                No redundant operations or constant expressions detected to optimize.
              </div>
            ) : (
              optimizer.logs.map((log, i) => (
                <div
                  key={i}
                  className="p-2 rounded bg-[#111827] border border-white/[0.06] text-xs font-mono"
                >
                  <div className="text-[#A79BFF] font-semibold mb-1">{log.pass}</div>
                  <div className="text-red-400/90 line-through text-[11px]">- {log.before}</div>
                  <div className="text-emerald-400 text-[11px]">+ {log.after}</div>
                  <div className="font-sans text-[11px] text-slate-400 mt-1">{log.reason}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TargetCodePanel({
  target,
  blocked,
}: {
  target: TargetCodeResult | null;
  blocked: boolean;
}) {
  if (blocked || !target) {
    return (
      <BlockedState
        title="Target Code Generation Blocked"
        message="Complete optimization to emit CYRA educational pseudo-assembly."
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0B1020]">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
          <Cpu className="w-4 h-4 text-emerald-400" />
          <span>Educational Pseudo-Assembly Target Code</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
          <span>Instructions: {target.instructions.length}</span>
          <span>Registers Used: {target.registerCount}</span>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 font-mono text-xs space-y-1">
        {target.instructions.map((inst) => (
          <div
            key={inst.index}
            className="flex items-center gap-3 px-2.5 py-1 rounded hover:bg-white/[0.03]"
          >
            <span className="w-7 text-right text-slate-600 select-none">{inst.index}</span>
            <span
              className={`min-w-[260px] ${
                inst.opcode.endsWith(':')
                  ? 'text-[#38BDF8] font-semibold'
                  : inst.opcode === 'HALT'
                    ? 'text-[#A79BFF] font-semibold'
                    : 'text-slate-100'
              }`}
            >
              {inst.text}
            </span>
            {inst.comment && <span className="text-slate-500">; {inst.comment}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function BlockedState({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-slate-400 p-6 text-center">
      <AlertCircle className="w-8 h-8 text-amber-400 mb-2" />
      <p className="text-sm font-medium text-slate-200">{title}</p>
      <p className="text-xs text-slate-400 mt-1">{message}</p>
    </div>
  );
}
