import { useCallback, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  Check,
  Cpu,
  GitBranch,
  Home,
  Layers,
  Play,
  ScanText,
  ShieldCheck,
  TableProperties,
  Zap,
} from 'lucide-react';
import {
  CyraCompiler,
  type CompilationResult,
  type CompilerPhaseId,
} from './compiler/pipeline/Compiler';
import { registerCyraLanguage } from './language/cyra-language';
import { CYRA_SAMPLES, type SampleProgram } from './samples/samples';
import { CyraPreloader } from './components/CyraPreloader';
import { LandingPage } from './components/Landing/LandingPage';
import { ReservedWordsPanel } from './components/ReservedWordsPanel';
import { SampleDropdown } from './components/SampleDropdown';
import { SyntaxAnalyzerDashboard } from './components/SyntaxAnalyzer/SyntaxAnalyzerDashboard';
import {
  TokenRegexDFAPanel,
  type DFASelectionRequest,
} from './components/TokenRegexDFAPanel';

type SidebarPhase = CompilerPhaseId | 'symbols' | 'reserved';

interface PhaseMeta {
  id: SidebarPhase;
  num: string;
  label: string;
  titlePrimary: string;
  titleSecondary: string;
  subtitle: string;
  group: 'Front-End' | 'Analysis' | 'Back-End' | 'Reference';
  icon: React.ReactNode;
  comingSoon?: boolean;
}

const SIDEBAR_PHASES: PhaseMeta[] = [
  {
    id: 'lexical',
    num: '01',
    label: 'Lexical Analyzer',
    titlePrimary: 'Lexical',
    titleSecondary: 'Analyzer',
    subtitle: 'Source code → Tokens → DFA visualization',
    group: 'Front-End',
    icon: <ScanText className="w-[18px] h-[18px]" />,
    comingSoon: false,
  },
  {
    id: 'syntax',
    num: '02',
    label: 'Syntax Analyzer',
    titlePrimary: 'Syntax',
    titleSecondary: 'Analyzer',
    subtitle: 'Top-Down & Bottom-Up Parsers · Tables · Automata · Parse Trees',
    group: 'Front-End',
    icon: <GitBranch className="w-[18px] h-[18px]" />,
    comingSoon: false,
  },
  {
    id: 'semantic',
    num: '03',
    label: 'Semantic Analyzer',
    titlePrimary: 'Semantic',
    titleSecondary: 'Analyzer',
    subtitle: 'Type checking → Scope validation → Declaration checks',
    group: 'Analysis',
    icon: <ShieldCheck className="w-[18px] h-[18px]" />,
    comingSoon: true,
  },
  {
    id: 'symbols',
    num: '04',
    label: 'Symbol Table',
    titlePrimary: 'Symbol',
    titleSecondary: 'Table',
    subtitle: 'Identifiers → Data types → Scope & initial values',
    group: 'Analysis',
    icon: <TableProperties className="w-[18px] h-[18px]" />,
    comingSoon: true,
  },
  {
    id: 'intermediate',
    num: '05',
    label: 'Intermediate Code',
    titlePrimary: 'Intermediate',
    titleSecondary: 'Code (TAC)',
    subtitle: 'AST → Three-Address Code (TAC)',
    group: 'Back-End',
    icon: <Layers className="w-[18px] h-[18px]" />,
    comingSoon: true,
  },
  {
    id: 'optimizer',
    num: '06',
    label: 'Code Optimization',
    titlePrimary: 'Code',
    titleSecondary: 'Optimization',
    subtitle: 'Constant folding → Propagation → Dead code elimination',
    group: 'Back-End',
    icon: <Zap className="w-[18px] h-[18px]" />,
    comingSoon: true,
  },
  {
    id: 'target',
    num: '07',
    label: 'Target Code',
    titlePrimary: 'Target',
    titleSecondary: 'Code Gen',
    subtitle: 'Optimized TAC → Educational pseudo-assembly',
    group: 'Back-End',
    icon: <Cpu className="w-[18px] h-[18px]" />,
    comingSoon: true,
  },
  {
    id: 'reserved',
    num: 'SPEC',
    label: 'Reserved Words',
    titlePrimary: 'Reserved',
    titleSecondary: 'Words & Spec',
    subtitle: '10 Keywords · 17 Cyber Operators & Condition Types · Booleans & Built-ins',
    group: 'Reference',
    icon: <BookMarked className="w-[18px] h-[18px]" />,
    comingSoon: false,
  },
];

const NAV_GROUPS: ('Front-End' | 'Analysis' | 'Back-End' | 'Reference')[] = [
  'Front-End',
  'Analysis',
  'Back-End',
  'Reference',
];

export function App() {
  const defaultSample = CYRA_SAMPLES.find((s) => s.id === 'arithmetic') ?? CYRA_SAMPLES[0];
  const [activeView, setActiveView] = useState<'landing' | 'studio'>('landing');
  const [selectedSampleId, setSelectedSampleId] = useState<string>(defaultSample.id);
  const [sourceCode, setSourceCode] = useState<string>(defaultSample.code);
  const [activePhase, setActivePhase] = useState<SidebarPhase>('lexical');
  const [preloader, setPreloader] = useState<{
    key: number;
    label: string;
    durationMs: number;
  }>({
    key: 0,
    label: 'COMPILER STUDIO',
    durationMs: 2400,
  });

  const triggerTabPreloader = useCallback((label: string, durationMs = 1450) => {
    setPreloader((prev) => ({
      key: prev.key + 1,
      label,
      durationMs,
    }));
  }, []);

  const handleSelectPhase = useCallback(
    (phaseId: SidebarPhase) => {
      if (phaseId === activePhase) return;
      const meta = SIDEBAR_PHASES.find((p) => p.id === phaseId);
      setActivePhase(phaseId);
      triggerTabPreloader((meta?.label ?? 'COMPILER STUDIO').toUpperCase(), 1450);
    },
    [activePhase, triggerTabPreloader]
  );
  const [compilation, setCompilation] = useState<CompilationResult | null>(null);
  const [dfaSelection, setDfaSelection] = useState<DFASelectionRequest | null>(null);

  const handleLaunchStudio = useCallback(
    (options?: { phase?: 'lexical' | 'syntax'; code?: string }) => {
      if (options?.code !== undefined) {
        setSourceCode(options.code);
      }
      setCompilation(null);
      const nextPhase = options?.phase ?? 'lexical';
      setActivePhase(nextPhase);
      setActiveView('studio');
      window.scrollTo({ top: 0 });
      const meta = SIDEBAR_PHASES.find((p) => p.id === nextPhase);
      triggerTabPreloader((meta?.label ?? 'COMPILER STUDIO').toUpperCase(), 1450);
    },
    [triggerTabPreloader]
  );

  const handleReturnHome = useCallback(() => {
    setActiveView('landing');
    window.scrollTo({ top: 0 });
    triggerTabPreloader('CYRA · HOME', 1200);
  }, [triggerTabPreloader]);

  const handleMount: OnMount = (_editor, monaco) => {
    registerCyraLanguage(monaco);
    monaco.editor.setTheme('cyra-dark');
    if (document.fonts) {
      document.fonts.ready.then(() => {
        monaco.editor.remeasureFonts();
      });
    }
    setTimeout(() => monaco.editor.remeasureFonts(), 250);
  };

  const runAnalysis = useCallback((codeToRun: string) => {
    if (!codeToRun.trim()) {
      setCompilation(null);
      return;
    }
    const res = CyraCompiler.compile(codeToRun, true);
    setCompilation(res);
  }, []);

  const handleSelectSample = (sample: SampleProgram) => {
    setSelectedSampleId(sample.id);
    setSourceCode(sample.code);
    setCompilation(null);
  };

  const handleClear = () => {
    setSourceCode('');
    setCompilation(null);
  };

  const lexer = compilation?.lexer ?? null;
  const summary = lexer?.summary;
  const lexicalErrors = lexer?.errors ?? [];
  const hasLexicalErrors = lexicalErrors.length > 0;

  const activePhaseMeta = SIDEBAR_PHASES.find((p) => p.id === activePhase)!;

  return (
    <>
      <CyraPreloader
        triggerKey={preloader.key}
        phaseLabel={preloader.label}
        durationMs={preloader.durationMs}
      />
      {activeView === 'landing' ? (
        <LandingPage onLaunchStudio={handleLaunchStudio} />
      ) : (
        <div className="min-h-screen flex flex-col lg:flex-row text-[#E4E4EC]">
          {/* Left Frosted Purple-Obsidian Sidebar */}
          <aside className="glass-sidebar w-full lg:w-72 shrink-0 lg:min-h-screen lg:sticky lg:top-0 lg:self-start flex flex-col justify-between px-4 py-6">
            <div>
              {/* Brand Header (Click to return Home) */}
              <button
                type="button"
                onClick={handleReturnHome}
                title="Back to CYRA Home"
                className="flex items-center gap-3 px-2 mb-6 text-left hover:opacity-90 transition-opacity cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.12] flex items-center justify-center">
                  <img
                    src="/cyra-logo.png"
                    alt="CYRA Logo"
                    className="w-4.5 h-4.5 object-contain"
                  />
                </div>
                <div>
                  <div className="text-base font-semibold text-white tracking-tight">CYRA</div>
                  <div className="text-xs text-[#8E90A2]">Compiler Studio</div>
                </div>
              </button>

          {/* Grouped Navigation */}
          <nav className="space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group}>
                <div className="px-2.5 mb-2 text-xs font-medium text-[#6C6E82]">{group}</div>
                <div className="space-y-1">
                  {SIDEBAR_PHASES.filter((p) => p.group === group).map((phase) => {
                    const isActive = activePhase === phase.id;
                    return (
                      <button
                        key={phase.id}
                        onClick={() => handleSelectPhase(phase.id)}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-[14px] transition-all cursor-pointer ${
                          isActive
                            ? 'glass-nav-active text-white font-medium'
                            : 'text-[#9A9BB0] hover:text-white hover:bg-white/[0.03]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className={isActive ? 'text-white' : 'text-[#73758A]'}>
                            {phase.icon}
                          </span>
                          <span className="truncate">{phase.label}</span>
                        </span>

                        {isActive ? (
                          <span className="w-[2px] h-4 rounded-full bg-white/85 shrink-0" />
                        ) : phase.comingSoon ? (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.09] text-[#9A9BB0] shrink-0">
                            Soon
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-[#5B5D70]">{phase.num}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="mt-6 pt-4 border-t border-white/[0.07] px-2 text-xs text-[#73758A] flex items-center justify-between">
          <span>Language: <span className="text-zinc-200 font-medium">CYRA</span></span>
          <span className="text-[#5B5D70]">v1.0</span>
        </div>
      </aside>

      {/* Right Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb Bar */}
        <header className="h-14 px-6 border-b border-white/[0.06] flex items-center justify-between gap-4 bg-[#09090E]/60 backdrop-blur-md">
          <div className="flex items-center gap-2 text-[13px] text-[#8E90A2]">
            <button
              type="button"
              onClick={handleReturnHome}
              title="Back to CYRA Landing Page"
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4 text-[#73758A]" />
              <span>Home</span>
            </button>
            <span className="text-[#525466]">/</span>
            <span>Workspace</span>
            <span className="text-[#525466]">/</span>
            <span className="text-zinc-200 font-medium">{activePhaseMeta.label}</span>
          </div>

          {compilation && !activePhaseMeta.comingSoon && (
            <span className="text-xs text-[#7D7F94] tabular-nums">
              {activePhase === 'lexical'
                ? `${compilation.lexer.durationMs} ms`
                : `${compilation.totalDurationMs} ms`}
            </span>
          )}
        </header>

        {/* Single-Column Vertical Flow */}
        <main className="w-full max-w-[1100px] mx-auto px-6 py-7 space-y-5 flex-1">
          {/* Clean Phase Header */}
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              <span className="text-white">{activePhaseMeta.titlePrimary} </span>
              <span className="text-[#8E90A2] font-normal">{activePhaseMeta.titleSecondary}</span>
            </h1>
            <p className="text-sm text-[#7D7F94] mt-1">{activePhaseMeta.subtitle}</p>
          </div>

          {activePhase === 'lexical' ? (
            <>
              {/* Source Code Card */}
              <section className="glass-card rounded-2xl p-5 space-y-4 relative z-20 overflow-visible">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-white">Source Code</h3>
                  <SampleDropdown
                    samples={CYRA_SAMPLES}
                    selectedId={selectedSampleId}
                    onSelect={handleSelectSample}
                  />
                </div>

                <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#0A0B10]">
                  <Editor
                    height="220px"
                    language="cyra"
                    theme="cyra-dark"
                    value={sourceCode}
                    onChange={(val) => {
                      setSourceCode(val ?? '');
                      setCompilation(null);
                    }}
                    onMount={handleMount}
                    options={{
                      fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                      fontSize: 13.5,
                      lineHeight: 21,
                      fontLigatures: false,
                      minimap: { enabled: false },
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      tabSize: 4,
                      padding: { top: 10, bottom: 10 },
                    }}
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => runAnalysis(sourceCode)}
                    className="glass-btn-purple flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-[13.5px] font-medium cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Tokenize</span>
                  </button>
                  <button
                    onClick={handleClear}
                    className="glass-btn-dark px-4 py-2.5 rounded-xl text-zinc-300 text-[13.5px] font-medium cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </section>

              {/* 4 Metric Cards */}
              <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <MetricBox label="Total Tokens" value={summary?.totalTokens ?? 0} />
                <MetricBox
                  label="Keywords"
                  value={summary?.reservedWords ?? 0}
                  onClick={() => {
                    document
                      .getElementById('lexical-reserved-words')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                />
                <MetricBox label="Identifiers" value={summary?.identifiers ?? 0} />
                <MetricBox label="Operators" value={summary?.operators ?? 0} />
              </section>

              {/* Token Table Card */}
              <section className="glass-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-white">Token Table</h3>
                  <span className="text-xs text-[#8E90A2] tabular-nums">
                    {lexer ? `${lexer.tokens.length} records` : '0 records'}
                  </span>
                </div>

                {hasLexicalErrors && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center gap-2 text-xs text-red-200">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>
                      {lexicalErrors.length} lexical error(s) encountered during scanning — offending lexemes halted in red error states (valid tokens shown below).
                    </span>
                  </div>
                )}

                <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
                      <tr>
                        <th className="py-2.5 px-3 font-medium w-14">#</th>
                        <th className="py-2.5 px-3 font-medium">Lexeme</th>
                        <th className="py-2.5 px-3 font-medium">Token Type</th>
                        <th className="py-2.5 px-3 font-medium w-20">Line</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] font-mono">
                      {!lexer ? (
                        <tr>
                          <td colSpan={4} className="py-4 px-3 text-[#7D7F94] font-sans">
                            Click Tokenize &amp; Generate DFA to generate tokens.
                          </td>
                        </tr>
                      ) : lexer.tokens.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 px-3 text-zinc-500 font-sans">
                            No tokens found in source code.
                          </td>
                        </tr>
                      ) : (
                        lexer.tokens.map((tok) => (
                          <tr
                            key={tok.index}
                            onClick={() => {
                              setDfaSelection({
                                kind: 'token',
                                tokenType: tok.type,
                                lexeme: tok.lexeme,
                                nonce: Date.now(),
                              });
                              document
                                .getElementById('token-regex-dfa')
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            title="Click to animate this token's DFA"
                            className="hover:bg-white/[0.04] cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3 text-zinc-500">{tok.index}</td>
                            <td className="py-2.5 px-3 text-white">{tok.lexeme}</td>
                            <td className="py-2.5 px-3">
                              <span className="inline-block px-2.5 py-0.5 rounded-full border border-[#A79BFF]/25 bg-[#8B7CFF]/10 text-[11px] text-[#D8D2FF] tracking-wide">
                                {tok.type}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-zinc-300">{tok.line}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Reserved Words & Operators Used in Current Program */}
              <ReservedWordsPanel id="lexical-reserved-words" tokens={lexer?.tokens ?? []} usedOnly />

              {/* Unified DFA Visualizer (Per-Token + Error States + Full DFA) */}
              <div id="token-regex-dfa" className="scroll-mt-6">
                <TokenRegexDFAPanel
                  lexer={lexer}
                  selectionRequest={dfaSelection}
                />
              </div>

              {/* Lexical Error Handler Card (Strict Phase 01: Lexical Errors Only) */}
              <section className="glass-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-white">Lexical Error Handler</h3>
                  {compilation && (
                    <span
                      className={`text-xs font-mono ${
                        hasLexicalErrors ? 'text-red-300' : 'text-emerald-300'
                      }`}
                    >
                      {lexicalErrors.length} lexical error(s)
                    </span>
                  )}
                </div>
                {!compilation ? (
                  <p className="text-[13px] text-[#7D7F94]">No analysis performed yet.</p>
                ) : !hasLexicalErrors ? (
                  <div className="flex items-center gap-1.5 text-[13px] text-emerald-400">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>
                      No lexical errors detected. All {lexer?.tokens.length ?? 0} tokens are lexically valid and passed cleanly to Syntax Analysis.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {lexicalErrors.map((err) => (
                      <div
                        key={err.id}
                        onClick={() => {
                          setDfaSelection({
                            kind: 'error',
                            lexeme: err.lexeme ?? '?',
                            errorId: err.id,
                            nonce: Date.now(),
                          });
                          document
                            .getElementById('token-regex-dfa')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        title="Click to inspect this lexical error in the DFA Visualizer"
                        className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 hover:border-red-400/45 text-[13px] font-mono text-red-300 cursor-pointer transition-colors"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-red-500/20 border border-red-500/30 text-[10px] font-semibold uppercase text-red-200">
                            {err.phase}
                          </span>
                          <span>
                            [{err.code}] Line {err.line}, Col {err.column}: {err.message}
                          </span>
                        </div>
                        {err.suggestion && (
                          <div className="font-sans text-zinc-400 mt-1">{err.suggestion}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Symbol Table Card */}
              <section className="glass-card rounded-2xl p-5">
                <h3 className="text-base font-semibold text-white mb-3">Symbol Table</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-[#8E90A2]">
                        <th className="py-2.5 px-3 font-medium">Identifier</th>
                        <th className="py-2.5 px-3 font-medium">Data Type</th>
                        <th className="py-2.5 px-3 font-medium">Initial Value</th>
                        <th className="py-2.5 px-3 font-medium">Line</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] font-mono">
                      {!compilation ? (
                        <tr>
                          <td colSpan={4} className="py-3 px-3 text-[#7D7F94] font-sans">
                            Run lexical analysis to inspect declarations.
                          </td>
                        </tr>
                      ) : !compilation.semantic || compilation.semantic.symbolTable.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-3 px-3 text-zinc-500 font-sans">
                            No variable or function declarations detected.
                          </td>
                        </tr>
                      ) : (
                        compilation.semantic.symbolTable.map((sym) => (
                          <tr key={sym.id} className="hover:bg-white/[0.025]">
                            <td className="py-2.5 px-3 text-white">{sym.name}</td>
                            <td className="py-2.5 px-3 text-[#C4BBFF]">{sym.dataType}</td>
                            <td className="py-2.5 px-3 text-zinc-300">{sym.initialValue}</td>
                            <td className="py-2.5 px-3 text-zinc-300">{sym.line}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : activePhase === 'syntax' ? (
            <SyntaxAnalyzerDashboard
              sourceCode={sourceCode}
              selectedSampleId={selectedSampleId}
              tokens={lexer?.tokens ?? []}
              onChangeSourceCode={(val) => setSourceCode(val)}
              onSelectSample={handleSelectSample}
              onTabSwitch={(label) => triggerTabPreloader(label, 950)}
              onSwitchToLexical={() => handleSelectPhase('lexical')}
            />
          ) : activePhase === 'reserved' ? (
            <ReservedWordsPanel tokens={lexer?.tokens ?? []} />
          ) : (
            <section className="glass-card rounded-2xl p-10 text-center flex flex-col items-center justify-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-white/[0.04] border border-white/[0.1] flex items-center justify-center text-zinc-300">
                {activePhaseMeta.icon}
              </div>

              <div className="text-xs font-medium uppercase tracking-wider text-[#8E90A2]">
                Phase {activePhaseMeta.num} · Planned
              </div>

              <h2 className="text-2xl font-semibold text-white">{activePhaseMeta.label}</h2>

              <p className="text-sm text-[#8E90A2] max-w-lg leading-relaxed">
                {activePhaseMeta.subtitle}. This phase is not yet implemented. Lexical Analysis and Syntax Analysis are active.
              </p>

              <button
                onClick={() => handleSelectPhase('lexical')}
                className="glass-btn-dark flex items-center gap-2 px-4 py-2 rounded-xl text-zinc-200 hover:text-white text-sm font-medium cursor-pointer mt-1"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Lexical Analyzer</span>
              </button>
            </section>
          )}

          {/* Footer */}
          <footer className="pt-2 pb-4 text-[13px] text-[#6C6E82]">
            CYRA Compiler Project · {activePhaseMeta.label}
          </footer>
        </main>
      </div>
    </div>
      )}
    </>
  );
}

function MetricBox({
  label,
  value,
  onClick,
}: {
  label: string;
  value: number;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      title={onClick ? 'Scroll to Reserved Words used in current code' : undefined}
      className={`glass-card rounded-xl p-4 ${
        onClick
          ? 'cursor-pointer hover:border-white/[0.2] transition-colors'
          : ''
      }`}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-[#8E90A2]">{label}</span>
        {onClick && <span className="text-[11px] text-[#7D7F94]">View →</span>}
      </div>
      <div className="text-2xl font-semibold text-white tabular-nums">{value}</div>
    </div>
  );
}

export default App;
