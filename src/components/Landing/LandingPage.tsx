import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  Cpu,
  GitBranch,
  Layers,
  Play,
  ScanText,
  ShieldCheck,
  TableProperties,
  Zap,
} from 'lucide-react';
import {
  CYRA_BOOLEAN_SPECS,
  CYRA_BUILTIN_SPECS,
  CYRA_DELIMITER_SPECS,
  CYRA_OPERATOR_SPECS,
  CYRA_RESERVED_WORD_SPECS,
} from '../../compiler/lexer/TokenTypes';
import { PracticePlayground } from './PracticePlayground';
import { highlightCppCode, highlightCyraCode } from '../../utils/highlightCyra';

type GuideTab = 'reserved' | 'operators' | 'builtins' | 'delimiters';
type NavSectionId = 'home' | 'architecture' | 'keywords' | 'practice' | 'pipeline';

const NAV_ITEMS: { id: NavSectionId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'keywords', label: 'Keywords' },
  { id: 'practice', label: 'Practice' },
  { id: 'pipeline', label: 'Pipeline' },
];

interface LandingPageProps {
  onLaunchStudio: (options?: { phase?: 'lexical' | 'syntax'; code?: string }) => void;
}

const PIPELINE_ITEMS: {
  num: string;
  name: string;
  detail: string;
  status: 'LIVE' | 'COMING SOON';
  phase?: 'lexical' | 'syntax';
  icon: React.ReactNode;
}[] = [
  {
    num: '01',
    name: 'Lexical Analyzer',
    detail: 'Character-by-character scanner, longest-match rules, prefix-tree DFA, and qERR trapping.',
    status: 'LIVE',
    phase: 'lexical',
    icon: <ScanText className="w-4 h-4" />,
  },
  {
    num: '02',
    name: 'Syntax Analyzer',
    detail: '8 real parsers: Recursive Descent, Predictive, LL(1), LR(0), SLR(1), CLR(1), LALR(1), Operator Precedence.',
    status: 'LIVE',
    phase: 'syntax',
    icon: <GitBranch className="w-4 h-4" />,
  },
  {
    num: '03',
    name: 'Semantic Analyzer',
    detail: 'Static type checks, scope hierarchy verification, and declaration validation.',
    status: 'COMING SOON',
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    num: '04',
    name: 'Symbol Table',
    detail: 'Scoped identifier registry tracking types, initial values, and line declarations.',
    status: 'COMING SOON',
    icon: <TableProperties className="w-4 h-4" />,
  },
  {
    num: '05',
    name: 'Intermediate Code (TAC)',
    detail: 'Three-address instruction emission for expressions, conditionals, and loops.',
    status: 'COMING SOON',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    num: '06',
    name: 'Code Optimization',
    detail: 'Constant folding, copy propagation, algebraic simplification, and dead-code pruning.',
    status: 'COMING SOON',
    icon: <Zap className="w-4 h-4" />,
  },
  {
    num: '07',
    name: 'Target Code Gen',
    detail: 'Register-based educational pseudo-assembly generation and program halt.',
    status: 'COMING SOON',
    icon: <Cpu className="w-4 h-4" />,
  },
];

export function LandingPage({ onLaunchStudio }: LandingPageProps) {
  const [guideTab, setGuideTab] = useState<GuideTab>('reserved');
  const [activeNav, setActiveNav] = useState<NavSectionId>('home');
  const heroRef = useRef<HTMLElement>(null);
  const clickLockUntilRef = useRef<number>(0);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, id: NavSectionId) => {
    e.preventDefault();
    clickLockUntilRef.current = Date.now() + 750;
    setActiveNav(id);
    if (id === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    let rafId = 0;

    const updateActiveOnScroll = () => {
      rafId = 0;
      if (Date.now() < clickLockUntilRef.current) return;

      if (window.scrollY < 140) {
        setActiveNav((prev) => (prev === 'home' ? prev : 'home'));
        return;
      }

      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40) {
        setActiveNav((prev) => (prev === 'pipeline' ? prev : 'pipeline'));
        return;
      }

      let next: NavSectionId = 'home';
      for (let i = NAV_ITEMS.length - 1; i >= 0; i--) {
        const id = NAV_ITEMS[i].id;
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 160) {
          next = id;
          break;
        }
      }
      setActiveNav((prev) => (prev === next ? prev : next));
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(updateActiveOnScroll);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  // GPU-composited transforms only (transform & opacity)
  const headlineY = useTransform(scrollYProgress, [0, 1], [0, 64]);
  const centerY = useTransform(scrollYProgress, [0, 1], [0, -38]);
  const centerScale = useTransform(scrollYProgress, [0, 1], [1, 0.95]);
  const rimOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.25]);

  return (
    <div className="min-h-screen text-zinc-200 selection:bg-white/20 selection:text-white overflow-x-clip">
      {/* 1. Minimal Top Navigation Bar */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/[0.07] bg-[#09090E]/65 backdrop-blur-xl">
        <div className="max-w-[1160px] mx-auto h-full px-6 flex items-center justify-between gap-4">
          <a
            href="#home"
            onClick={(e) => handleNavClick(e, 'home')}
            className="flex items-center gap-2.5 shrink-0"
          >
            <img src="/cyra-logo.png" alt="CYRA Logo" className="w-5 h-5 object-contain" />
            <span className="text-base font-semibold tracking-tight text-white">cyra</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[13px] text-zinc-400">
            {NAV_ITEMS.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => handleNavClick(e, item.id)}
                  className={`relative py-1 transition-colors ${
                    isActive ? 'text-white font-medium' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="landing-nav-underline"
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute left-0 right-0 -bottom-1 h-[1.5px] bg-white rounded-full"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => onLaunchStudio({ phase: 'lexical' })}
            className="px-4 py-2 rounded-sm bg-white text-[#08080C] hover:bg-zinc-200 text-xs font-semibold tracking-wide transition-colors cursor-pointer shrink-0"
          >
            Launch Studio
          </button>
        </div>
      </header>

      {/* 2. Parallax Editorial Hero */}
      <section
        id="home"
        ref={heroRef}
        className="relative max-w-[1160px] mx-auto px-6 pt-14 pb-20 lg:pt-20 lg:pb-24"
      >
        {/* Layered Purple Studio Atmospheric Blur modulated by GPU opacity */}
        <motion.div
          aria-hidden="true"
          style={{ opacity: rimOpacity }}
          className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 w-[620px] h-[380px] rounded-full will-change-[opacity]"
        >
          <div
            className="w-full h-full rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(139, 124, 255, 0.24) 0%, rgba(92, 80, 184, 0.12) 45%, transparent 72%)',
              filter: 'blur(48px)',
            }}
          />
        </motion.div>

        {/* Monumental Two-Tone Display Headline */}
        <motion.div
          style={{ y: headlineY }}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative text-center select-none will-change-transform"
        >
          <h1 className="text-[clamp(3rem,9vw,6.5rem)] font-semibold tracking-[-0.04em] leading-[0.94] text-white">
            - CYRA -
          </h1>
          <div className="text-[clamp(2.4rem,7.2vw,5.25rem)] font-semibold tracking-[-0.04em] leading-[0.98] text-zinc-600 mt-2">
            the cyber compiler
          </div>
        </motion.div>

        {/* 3-Column Editorial Hero Row */}
        <div className="relative mt-12 lg:mt-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-8">
          {/* Left Editorial Controls */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-4 space-y-5 order-2 lg:order-1"
          >
            <p className="text-sm font-normal text-zinc-300 max-w-[300px] leading-relaxed">
              Custom Yet Revolutionary Architecture — C++ block structure rebuilt with Pure Cyber-CYRA keywords and real compiler visualization.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onLaunchStudio({ phase: 'lexical' })}
                className="px-5 py-2.5 rounded-sm bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs font-medium text-white transition-colors cursor-pointer"
              >
                Launch Studio
              </button>
              <a
                href="#practice"
                onClick={(e) => handleNavClick(e, 'practice')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white transition-colors"
              >
                <span>Practice Demo</span>
                <Play className="w-3 h-3 fill-current text-white" />
              </a>
            </div>
          </motion.div>

          {/* Centerpiece: Clean Monochrome Obsidian Medallion */}
          <motion.div
            style={{ y: centerY, scale: centerScale }}
            className="lg:col-span-4 flex items-center justify-center relative order-1 lg:order-2 py-4 will-change-transform"
          >
            <div className="relative w-56 h-56 sm:w-60 sm:h-60 flex items-center justify-center">
              <svg
                viewBox="0 0 240 240"
                className="absolute inset-0 w-full h-full"
                aria-hidden="true"
              >
                <circle
                  cx="120"
                  cy="120"
                  r="114"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="1"
                  strokeDasharray="3 6"
                />
                <circle
                  cx="120"
                  cy="120"
                  r="88"
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
              </svg>

              <div className="w-36 h-36 rounded-full glass-card border border-white/[0.14] shadow-[0_24px_60px_-14px_rgba(128,118,214,0.32),inset_0_1px_0_rgba(255,255,255,0.12)] flex flex-col items-center justify-center relative z-10">
                <img
                  src="/cyra-logo.png"
                  alt="CYRA Core"
                  className="w-12 h-12 object-contain"
                />
                <span className="mt-2 text-[11px] font-medium tracking-[0.18em] text-zinc-400">
                  q0 → q6
                </span>
              </div>
            </div>
          </motion.div>

          {/* Right Architectural Stat Boxes */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.16 }}
            className="lg:col-span-4 flex lg:justify-end gap-3 order-3"
          >
            <div className="w-36 p-4 glass-card rounded-lg flex flex-col justify-between h-28">
              <div className="text-3xl font-bold text-white tracking-tight">42</div>
              <div className="text-xs font-medium text-zinc-300 leading-tight">
                Reserved Words
                <span className="block text-zinc-500 font-normal mt-0.5">6 KW · 4 Types</span>
              </div>
            </div>

            <div className="w-36 p-4 glass-card rounded-lg flex flex-col justify-between h-28">
              <div className="text-3xl font-bold text-white tracking-tight">8</div>
              <div className="text-xs font-medium text-zinc-300 leading-tight">
                Syntax Parsers
                <span className="block text-zinc-500 font-normal mt-0.5">LL(1) &amp; LR Suite</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* 3. Quiet Technical Strip */}
        <div className="mt-14 pt-6 border-t border-white/[0.06] flex flex-col items-center gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-500">
            CORE ARCHITECTURE
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-sm font-medium text-zinc-300">
            <span>Prefix-Tree Lexical DFA</span>
            <span>LL(1) &amp; Recursive Descent</span>
            <span>LR(0) · SLR(1) · CLR(1) · LALR(1)</span>
            <span>Operator Precedence</span>
            <span>C++ Inspired</span>
          </div>
        </div>
      </section>

      {/* 4. Editorial Two-Tone Manifesto Statement */}
      <section className="max-w-[1160px] mx-auto px-6 py-16 border-t border-white/[0.06]">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-4xl mx-auto text-2xl sm:text-3xl lg:text-[34px] font-medium tracking-[-0.02em] leading-[1.22] uppercase"
        >
          <span className="text-white">WE BUILT CYRA TO MAKE COMPILER CONSTRUCTION </span>
          <span className="text-zinc-600">
            VISIBLE, INTERACTIVE, AND REAL — FROM LEXICAL AUTOMATA TO PARSE TREES.
          </span>
        </motion.h2>
      </section>

      {/* 5. Split Architectural Showcase: CYRA x C++ */}
      <section
        id="architecture"
        className="max-w-[1160px] mx-auto px-6 py-16 border-t border-white/[0.06] scroll-mt-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-5 space-y-5"
          >
            <h3 className="text-3xl sm:text-4xl font-medium tracking-[-0.02em] leading-[1.08] uppercase">
              <span className="text-white">CYRA × C++: ONE </span>
              <span className="text-zinc-600">STRUCTURE, CYBER SYNTAX</span>
            </h3>

            <p className="text-sm text-zinc-300 leading-relaxed">
              CYRA keeps the disciplined imperative structure of C++ — brace-delimited scopes{' '}
              <span className="font-semibold text-white">{'{ }'}</span>, semicolon terminators{' '}
              <span className="font-semibold text-white">;</span>, static types, and{' '}
              <span className="font-semibold text-white">//</span> comments — while replacing cryptic symbols with clean Cyber words like{' '}
              <span className="font-semibold text-white">guard</span>,{' '}
              <span className="font-semibold text-white">boost</span>, and{' '}
              <span className="font-semibold text-white">atleast</span>.
            </p>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => onLaunchStudio({ phase: 'lexical' })}
                className="px-5 py-2.5 rounded-sm bg-white text-[#08080C] hover:bg-zinc-200 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer"
              >
                LAUNCH STUDIO
              </button>
            </div>
          </motion.div>

          {/* Hardware-Styled Glass Engine Spec Card */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7 relative"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 w-72 h-72 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(139, 124, 255, 0.16) 0%, rgba(88, 76, 168, 0.06) 50%, transparent 72%)',
                filter: 'blur(36px)',
              }}
            />
            <div className="glass-card rounded-2xl p-6 relative overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.07]">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-white" />
                  <span className="text-xs font-semibold tracking-wider text-white">
                    CYRA-C1 COMPILER ENGINE
                  </span>
                </div>
                <span className="text-[11px] font-medium text-zinc-400">
                  PURE CYBER-CYRA SPEC
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
                <div className="rounded-lg bg-[#07080B] border border-white/[0.06] p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    C++ Inspiration
                  </div>
                  <pre className="font-mono text-xs leading-relaxed overflow-x-auto">
                    {highlightCppCode(`int marks = 85;
if (marks >= 50) {
    cout << "Pass";
}
for (int i = 1; i <= 3; i++) {
    cout << i;
}`)}
                  </pre>
                </div>

                <div className="rounded-lg bg-[#07080B] border border-white/[0.14] p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
                    Pure Cyber-CYRA
                  </div>
                  <pre className="font-mono text-xs leading-relaxed overflow-x-auto">
                    {highlightCyraCode(`define num marks = 85;
guard (marks atleast 50) {
    emit("Pass");
}
scan (define num i = 1; i atmost 3; i bump) {
    emit(i);
}`)}
                  </pre>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 6. Complete CYRA Reserved Words & Language Guide */}
      <section
        id="keywords"
        className="max-w-[1160px] mx-auto px-6 py-16 border-t border-white/[0.06] space-y-6 scroll-mt-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400 mb-2">
              LANGUAGE SPECIFICATION
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              CYRA Reserved Words &amp; Operators
            </h2>
            <p className="text-sm text-zinc-400 mt-1">
              Every reserved keyword, data type, Cyber operator, boolean literal, and built-in function supported by CYRA.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'reserved', label: '10 Reserved Words' },
                { id: 'operators', label: '17 Cyber Operators' },
                { id: 'builtins', label: 'Booleans & Built-ins' },
                { id: 'delimiters', label: 'Delimiters (9)' },
              ] as { id: GuideTab; label: string }[]
            ).map((t) => {
              const active = guideTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setGuideTab(t.id)}
                  className={`px-3.5 py-2 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#08080C]'
                      : 'bg-white/[0.03] border border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass-card rounded-2xl overflow-hidden">
          {guideTab === 'reserved' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[#0F1016] border-b border-white/[0.08] text-zinc-400">
                  <tr>
                    <th className="py-3 px-4 font-medium w-12">#</th>
                    <th className="py-3 px-4 font-medium">Reserved Word</th>
                    <th className="py-3 px-4 font-medium">Token Type</th>
                    <th className="py-3 px-4 font-medium">C++ Equivalent</th>
                    <th className="py-3 px-4 font-medium">Where Used</th>
                    <th className="py-3 px-4 font-medium">Example</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {CYRA_RESERVED_WORD_SPECS.map((r, i) => (
                    <tr key={r.word} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 text-zinc-500 font-medium">{i + 1}</td>
                      <td className="py-2.5 px-4 text-white font-semibold">{r.word}</td>
                      <td className="py-2.5 px-4 text-xs text-zinc-400 font-medium">{r.tokenType}</td>
                      <td className="py-2.5 px-4 text-xs text-zinc-400 whitespace-nowrap">
                        {r.cppEquivalent}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-300">{r.whereUsed}</td>
                      <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                        {highlightCyraCode(r.example)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {guideTab === 'operators' && (
            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="sticky top-0 bg-[#0F1016] border-b border-white/[0.08] text-zinc-400">
                  <tr>
                    <th className="py-3 px-4 font-medium w-12">#</th>
                    <th className="py-3 px-4 font-medium">Operator</th>
                    <th className="py-3 px-4 font-medium">Operator Type</th>
                    <th className="py-3 px-4 font-medium">C++ Symbol</th>
                    <th className="py-3 px-4 font-medium">Condition &amp; Usage</th>
                    <th className="py-3 px-4 font-medium">Example</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {CYRA_OPERATOR_SPECS.map((op, i) => (
                    <tr key={op.operator} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 text-zinc-500 font-medium">{i + 1}</td>
                      <td className="py-2.5 px-4 text-white font-semibold">
                        {op.operator}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-400 font-medium">
                        {op.category}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-400">
                        {op.cppSymbol}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-300">{op.whereUsed}</td>
                      <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                        {highlightCyraCode(op.example)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {guideTab === 'builtins' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[#0F1016] border-b border-white/[0.08] text-zinc-400">
                  <tr>
                    <th className="py-3 px-4 font-medium w-12">#</th>
                    <th className="py-3 px-4 font-medium">Lexeme</th>
                    <th className="py-3 px-4 font-medium">Kind</th>
                    <th className="py-3 px-4 font-medium">C++ Equivalent</th>
                    <th className="py-3 px-4 font-medium">Usage</th>
                    <th className="py-3 px-4 font-medium">Example</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {[...CYRA_BOOLEAN_SPECS, ...CYRA_BUILTIN_SPECS].map((item, i) => (
                    <tr key={item.lexeme} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 text-zinc-500 font-medium">{i + 1}</td>
                      <td className="py-2.5 px-4 text-white font-semibold">
                        {item.lexeme}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-400 font-medium">{item.kind}</td>
                      <td className="py-2.5 px-4 text-xs text-zinc-400 whitespace-nowrap">
                        {item.cppEquivalent}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-300">{item.whereUsed}</td>
                      <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                        {highlightCyraCode(item.example)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {guideTab === 'delimiters' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[#0F1016] border-b border-white/[0.08] text-zinc-400">
                  <tr>
                    <th className="py-3 px-4 font-medium w-12">#</th>
                    <th className="py-3 px-4 font-medium">Delimiter</th>
                    <th className="py-3 px-4 font-medium">Where Used</th>
                    <th className="py-3 px-4 font-medium">Example</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {CYRA_DELIMITER_SPECS.map((d, i) => (
                    <tr key={d.lexeme} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 text-zinc-500 font-medium">{i + 1}</td>
                      <td className="py-2.5 px-4 text-white font-semibold">{d.lexeme}</td>
                      <td className="py-2.5 px-4 text-xs text-zinc-300">{d.whereUsed}</td>
                      <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                        {highlightCyraCode(d.example)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 7. Live Interactive Practice Compiler */}
      <section
        id="practice"
        className="max-w-[1160px] mx-auto px-6 py-16 border-t border-white/[0.06] space-y-6 scroll-mt-20"
      >
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400 mb-2">
            LIVE SANDBOX
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Practice CYRA Compiler
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            Write or edit Pure Cyber-CYRA code below to test real tokenization, execution output, used words, and error reporting.
          </p>
        </div>

        <PracticePlayground
          onOpenInStudio={(code, phase) => onLaunchStudio({ phase: phase ?? 'lexical', code })}
        />
      </section>

      {/* 8. 7-Phase Compiler Pipeline Grid */}
      <section
        id="pipeline"
        className="max-w-[1160px] mx-auto px-6 py-16 border-t border-white/[0.06] space-y-6 scroll-mt-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400 mb-2">
              COMPILER ARCHITECTURE
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              7-Phase Pipeline
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onLaunchStudio({ phase: 'lexical' })}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
          >
            <span>Open Full Compiler Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {PIPELINE_ITEMS.map((item) => {
            const isLive = item.status === 'LIVE';
            return (
              <div
                key={item.num}
                onClick={isLive && item.phase ? () => onLaunchStudio({ phase: item.phase }) : undefined}
                role={isLive ? 'button' : undefined}
                tabIndex={isLive ? 0 : undefined}
                onKeyDown={
                  isLive && item.phase
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onLaunchStudio({ phase: item.phase });
                        }
                      }
                    : undefined
                }
                className={`p-5 rounded-2xl glass-card transition-colors flex flex-col justify-between gap-4 ${
                  isLive
                    ? 'border-white/[0.14] hover:border-white/30 cursor-pointer'
                    : 'opacity-70'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-400">{item.num}</span>
                    <span className="text-[11px] font-semibold tracking-wider text-zinc-400">
                      {item.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-white font-medium text-sm">
                    <span className={isLive ? 'text-white' : 'text-zinc-500'}>
                      {item.icon}
                    </span>
                    <span>{item.name}</span>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed">{item.detail}</p>
                </div>

                {isLive && (
                  <div className="text-xs font-medium text-zinc-300 flex items-center gap-1">
                    <span>Explore Phase {item.num}</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] py-8">
        <div className="max-w-[1160px] mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-2.5">
            <img src="/cyra-logo.png" alt="CYRA" className="w-4 h-4 object-contain opacity-80" />
            <span>CYRA Compiler Studio · Compiler Construction Project</span>
          </div>
          <button
            type="button"
            onClick={() => onLaunchStudio({ phase: 'lexical' })}
            className="text-zinc-300 hover:text-white font-medium cursor-pointer"
          >
            Launch Compiler Studio →
          </button>
        </div>
      </footer>
    </div>
  );
}
