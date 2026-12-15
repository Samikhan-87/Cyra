import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  Cpu,
  FileCode2,
  FolderTree,
  GitBranch,
  Layers,
  MinusCircle,
  ScanText,
  ShieldCheck,
  TableProperties,
  Terminal,
  Zap,
} from 'lucide-react';
import type { CompilerPhaseId, PhaseStatus } from '../../compiler/pipeline/Compiler';
import { CYRA_SAMPLES, type SampleProgram } from '../../samples/samples';

export type ActivityView = 'phases' | 'explorer' | 'spec';
export type WorkspacePhase = CompilerPhaseId | 'symbols';

interface IDESidebarProps {
  activity: ActivityView;
  onActivityChange: (a: ActivityView) => void;
  activePhase: WorkspacePhase;
  onSelectPhase: (p: WorkspacePhase) => void;
  phaseStatuses: Record<CompilerPhaseId, PhaseStatus>;
  activeSampleFile: string;
  onSelectSample: (s: SampleProgram) => void;
  errorCount: number;
  onOpenErrors: () => void;
}

const PHASES: {
  id: WorkspacePhase;
  num: string;
  label: string;
  sub: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'lexical',
    num: '01',
    label: 'Lexical Analyzer',
    sub: 'Tokens & Graphviz DFA',
    icon: <ScanText className="w-4 h-4" />,
  },
  {
    id: 'syntax',
    num: '02',
    label: 'Syntax Analyzer',
    sub: 'AST & EBNF Grammar',
    icon: <GitBranch className="w-4 h-4" />,
  },
  {
    id: 'semantic',
    num: '03',
    label: 'Semantic Analyzer',
    sub: 'Type & Scope Checks',
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    id: 'symbols',
    num: '04',
    label: 'Symbol Table',
    sub: 'Identifiers & Scopes',
    icon: <TableProperties className="w-4 h-4" />,
  },
  {
    id: 'intermediate',
    num: '05',
    label: 'Intermediate Code',
    sub: 'Three-Address Code',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    id: 'optimizer',
    num: '06',
    label: 'Code Optimizer',
    sub: 'Folding & DCE Passes',
    icon: <Zap className="w-4 h-4" />,
  },
  {
    id: 'target',
    num: '07',
    label: 'Target Code Gen',
    sub: 'Pseudo-Assembly',
    icon: <Cpu className="w-4 h-4" />,
  },
];

function StatusDot({ status }: { status: PhaseStatus }) {
  switch (status) {
    case 'success':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'error':
      return <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />;
    case 'blocked':
      return <MinusCircle className="w-3.5 h-3.5 text-slate-600 shrink-0" />;
    default:
      return <span className="w-2 h-2 rounded-full bg-slate-600 shrink-0" />;
  }
}

export function IDESidebar({
  activity,
  onActivityChange,
  activePhase,
  onSelectPhase,
  phaseStatuses,
  activeSampleFile,
  onSelectSample,
  errorCount,
  onOpenErrors,
}: IDESidebarProps) {
  return (
    <div className="flex h-full bg-[#111827] border-r border-white/[0.08] shrink-0">
      {/* Far-Left Activity Bar */}
      <div className="w-11 flex flex-col items-center py-2.5 gap-2 bg-[#0B1020] border-r border-white/[0.08]">
        <ActivityBtn
          active={activity === 'phases'}
          onClick={() => onActivityChange('phases')}
          title="Compiler Pipeline Phases"
          icon={<Terminal className="w-4 h-4" />}
        />
        <ActivityBtn
          active={activity === 'explorer'}
          onClick={() => onActivityChange('explorer')}
          title="Sample Programs Explorer"
          icon={<FolderTree className="w-4 h-4" />}
        />
        <ActivityBtn
          active={activePhase === 'symbols' && activity === 'phases'}
          onClick={() => {
            onActivityChange('phases');
            onSelectPhase('symbols');
          }}
          title="Symbol Table"
          icon={<TableProperties className="w-4 h-4" />}
        />
        <ActivityBtn
          active={false}
          onClick={onOpenErrors}
          title="Error Diagnostics"
          badge={errorCount > 0 ? errorCount : undefined}
          icon={<AlertCircle className="w-4 h-4" />}
        />
        <ActivityBtn
          active={activity === 'spec'}
          onClick={() => onActivityChange('spec')}
          title="CYRA Language Specification"
          icon={<BookMarked className="w-4 h-4" />}
        />
      </div>

      {/* Sidebar Content */}
      <div className="w-60 flex flex-col min-h-0">
        {activity === 'phases' && (
          <>
            <div className="px-3 py-2.5 border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Compiler Pipeline
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {PHASES.map((p) => {
                const isActive = activePhase === p.id;
                const status: PhaseStatus =
                  p.id === 'symbols' ? phaseStatuses.semantic : phaseStatuses[p.id];
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelectPhase(p.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#8B7CFF]/15 border border-[#8B7CFF]/45 text-white shadow-sm'
                        : 'border border-transparent hover:bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        isActive
                          ? 'bg-[#8B7CFF]/30 text-[#E0DCFF]'
                          : 'bg-white/[0.05] text-slate-500'
                      }`}
                    >
                      {p.num}
                    </span>
                    <span className={isActive ? 'text-[#38BDF8]' : 'text-slate-400'}>{p.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium truncate">{p.label}</div>
                      <div className="text-[10px] text-slate-500 truncate">{p.sub}</div>
                    </div>
                    <StatusDot status={status} />
                  </button>
                );
              })}
            </div>
          </>
        )}

        {activity === 'explorer' && (
          <>
            <div className="px-3 py-2.5 border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              CYRA Sample Programs ({CYRA_SAMPLES.length})
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {CYRA_SAMPLES.map((s) => {
                const active = s.fileName === activeSampleFile;
                return (
                  <button
                    key={s.id}
                    onClick={() => onSelectSample(s)}
                    className={`w-full flex items-start gap-2 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-white'
                        : 'border border-transparent hover:bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    <FileCode2
                      className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                        s.category === 'Error Demos' ? 'text-red-400' : 'text-[#38BDF8]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{s.title}</div>
                      <div className="text-[10px] font-mono text-slate-500 truncate">
                        {s.fileName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {activity === 'spec' && (
          <>
            <div className="px-3 py-2.5 border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              CYRA Language Spec
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs text-slate-300">
              <div>
                <div className="text-[11px] font-semibold text-[#A79BFF] mb-1">
                  10 Reserved Words
                </div>
                <div className="flex flex-wrap gap-1 font-mono text-[11px]">
                  {['module', 'define', 'num', 'dec', 'text', 'bool', 'guard', 'fallback', 'while', 'for'].map(
                    (kw) => (
                      <span
                        key={kw}
                        className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08]"
                      >
                        {kw}
                      </span>
                    )
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-[#38BDF8] mb-1">
                  Built-in Functions
                </div>
                <div className="font-mono text-[11px] space-y-0.5 text-slate-400">
                  <div>emit(val) — output</div>
                  <div>ask() — read input</div>
                  <div>give(val) — return</div>
                  <div>length(text) — length</div>
                  <div>toText(val) — stringify</div>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-emerald-400 mb-1">
                  Boolean Literals
                </div>
                <div className="font-mono text-[11px] text-slate-400">true, false</div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ActivityBtn({
  active,
  onClick,
  title,
  icon,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  icon: React.ReactNode;
  badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`relative p-2 rounded-md transition-colors cursor-pointer ${
        active
          ? 'bg-[#8B7CFF]/20 text-[#C4BBFF] border border-[#8B7CFF]/40'
          : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
      }`}
    >
      {icon}
      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[9px] font-mono flex items-center justify-center">
          {badge}
        </span>
      )}
    </button>
  );
}
