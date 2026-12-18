import { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  Flag,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { GlassDropdown, type GlassDropdownOption } from '../GlassDropdown';
import {
  createGrammar,
  formatGrammarText,
  normalizeRhs,
  parseGrammarText,
} from '../../compiler/syntax/grammarModel';
import { GRAMMAR_PRESETS } from '../../compiler/syntax/grammarPresets';
import {
  eliminateImmediateLeftRecursion,
  leftFactorGrammar,
} from '../../compiler/syntax/grammarTransformer';
import { validateGrammar } from '../../compiler/syntax/grammarValidator';
import type { Grammar, GrammarTransformLog } from '../../compiler/syntax/types';

interface GrammarEditorPanelProps {
  grammar: Grammar;
  onChangeGrammar: (next: Grammar) => void;
}

export function GrammarEditorPanel({ grammar, onChangeGrammar }: GrammarEditorPanelProps) {
  const [newLhs, setNewLhs] = useState('');
  const [newRhs, setNewRhs] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLhs, setEditLhs] = useState('');
  const [editRhs, setEditRhs] = useState('');
  const [rawMode, setRawMode] = useState(false);
  const [rawText, setRawText] = useState(() => formatGrammarText(grammar));
  const [transformLogs, setTransformLogs] = useState<GrammarTransformLog[]>([]);

  const validation = validateGrammar(grammar);

  const commitProductions = (
    nextStart: string,
    prods: { lhs: string; rhs: string[] }[],
    name = grammar.name
  ) => {
    const next = createGrammar(grammar.id, name, grammar.description, nextStart, prods);
    onChangeGrammar(next);
    setRawText(formatGrammarText(next));
  };

  const handleAddProduction = (e: React.FormEvent) => {
    e.preventDefault();
    const lhs = newLhs.trim();
    if (!lhs) return;
    const rhs = normalizeRhs(newRhs.trim().split(/\s+/));
    commitProductions(grammar.startSymbol || lhs, [
      ...grammar.productions.map((p) => ({ lhs: p.lhs, rhs: [...p.rhs] })),
      { lhs, rhs },
    ]);
    setNewLhs('');
    setNewRhs('');
  };

  const handleSaveEdit = (id: number) => {
    const lhs = editLhs.trim();
    if (!lhs) return;
    const rhs = normalizeRhs(editRhs.trim().split(/\s+/));
    const updated = grammar.productions.map((p) =>
      p.id === id ? { lhs, rhs } : { lhs: p.lhs, rhs: [...p.rhs] }
    );
    commitProductions(grammar.startSymbol, updated);
    setEditingId(null);
  };

  const handleDelete = (id: number) => {
    const remaining = grammar.productions
      .filter((p) => p.id !== id)
      .map((p) => ({ lhs: p.lhs, rhs: [...p.rhs] }));
    commitProductions(grammar.startSymbol, remaining);
  };

  const handleApplyRaw = () => {
    const parsed = parseGrammarText(
      rawText,
      grammar.startSymbol,
      grammar.id,
      grammar.name,
      grammar.description
    );
    onChangeGrammar(parsed);
    setRawMode(false);
  };

  const handleEliminateLR = () => {
    const res = eliminateImmediateLeftRecursion(grammar);
    setTransformLogs(res.logs);
    onChangeGrammar(res.grammar);
    setRawText(formatGrammarText(res.grammar));
  };

  const handleLeftFactor = () => {
    const res = leftFactorGrammar(grammar);
    setTransformLogs(res.logs);
    onChangeGrammar(res.grammar);
    setRawText(formatGrammarText(res.grammar));
  };

  const handleExportGrammar = () => {
    const payload = JSON.stringify(
      {
        name: grammar.name,
        startSymbol: grammar.startSymbol,
        text: formatGrammarText(grammar),
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${grammar.id}-grammar.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportGrammar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      try {
        const json = JSON.parse(content);
        if (typeof json.text === 'string') {
          const parsed = parseGrammarText(json.text, json.startSymbol, 'imported', json.name ?? file.name);
          onChangeGrammar(parsed);
          setRawText(formatGrammarText(parsed));
          return;
        }
      } catch {
        // Fallback to plain CFG text
      }
      const parsed = parseGrammarText(content, undefined, 'imported', file.name);
      onChangeGrammar(parsed);
      setRawText(formatGrammarText(parsed));
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar & Presets */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">Shared Grammar Editor</h3>
            <p className="text-[13px] text-[#8E90A2]">
              All 8 parsers, FIRST/FOLLOW, tables, and automata rebuild automatically when grammar changes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <GlassDropdown
              ariaLabel="Load Grammar Preset"
              placeholder="Load Sample Grammar..."
              options={GRAMMAR_PRESETS.map(
                (p): GlassDropdownOption => ({
                  value: p.id,
                  label: p.name,
                  subtitle: `${p.productions.length} rules · start: ${p.startSymbol}`,
                  badge: p.id === 'cyra-default' ? 'CYRA' : 'Preset',
                  accent: p.id === 'cyra-default' ? 'purple' : 'default',
                  icon: <BookOpen className="w-4 h-4" />,
                })
              )}
              value={GRAMMAR_PRESETS.some((p) => p.id === grammar.id) ? grammar.id : ''}
              onChange={(val) => {
                const found = GRAMMAR_PRESETS.find((p) => p.id === val);
                if (found) {
                  setTransformLogs([]);
                  onChangeGrammar(found);
                  setRawText(formatGrammarText(found));
                }
              }}
              icon={<BookOpen className="w-4 h-4" />}
              menuWidthClass="w-80 sm:w-96"
            />

            <button
              type="button"
              onClick={() => {
                setTransformLogs([]);
                onChangeGrammar(GRAMMAR_PRESETS[0]);
                setRawText(formatGrammarText(GRAMMAR_PRESETS[0]));
              }}
              className="glass-btn-dark flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-zinc-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset CYRA</span>
            </button>

            <button
              type="button"
              onClick={handleExportGrammar}
              className="glass-btn-dark flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-zinc-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#A79BFF]" />
              <span>Export</span>
            </button>

            <label className="glass-btn-dark flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-zinc-200 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              <span>Import</span>
              <input type="file" accept=".json,.txt,.cfg" className="hidden" onChange={handleImportGrammar} />
            </label>
          </div>
        </div>

        {/* Start Symbol + Transformations + Validation Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#8E90A2]">Start Symbol:</span>
            <GlassDropdown
              ariaLabel="Start Symbol"
              compact
              align="left"
              menuWidthClass="w-60"
              icon={<Flag className="w-3.5 h-3.5 text-[#C4BBFF]" />}
              options={grammar.nonTerminals.map((nt) => ({
                value: nt,
                label: nt,
                badge: nt === grammar.startSymbol ? 'Start' : undefined,
                accent: nt === grammar.startSymbol ? 'purple' : 'default',
              }))}
              value={grammar.startSymbol}
              onChange={(val) =>
                commitProductions(
                  val,
                  grammar.productions.map((p) => ({ lhs: p.lhs, rhs: [...p.rhs] }))
                )
              }
            />
            <span className="text-[#6C6E82] font-mono ml-2">
              {grammar.nonTerminals.length} non-terminals · {grammar.terminals.length} terminals ·{' '}
              {grammar.productions.length} productions
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEliminateLR}
              className="glass-btn-purple flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Eliminate Left Recursion</span>
            </button>
            <button
              type="button"
              onClick={handleLeftFactor}
              className="glass-btn-purple flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Left Factor</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRawText(formatGrammarText(grammar));
                setRawMode(!rawMode);
              }}
              className="glass-btn-dark px-3 py-1.5 rounded-xl text-xs text-zinc-200 cursor-pointer"
            >
              {rawMode ? 'Structured View' : 'Raw CFG Text'}
            </button>
          </div>
        </div>

        {/* Validation Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <StatusPill ok={validation.valid} label={validation.valid ? 'Valid CFG' : 'Invalid CFG'} />
          <StatusPill
            ok={!validation.hasLeftRecursion}
            label={
              validation.hasLeftRecursion
                ? `Left Recursion: ${validation.leftRecursiveNonTerminals.join(', ')}`
                : 'No Left Recursion'
            }
          />
          <StatusPill
            ok={!validation.hasCommonPrefix}
            label={
              validation.hasCommonPrefix
                ? `Common Prefix: ${validation.commonPrefixNonTerminals.join(', ')}`
                : 'Factored'
            }
          />
          <StatusPill
            ok={validation.isOperatorGrammar}
            label={
              validation.isOperatorGrammar ? 'Operator-Grammar Compatible' : 'Not Operator Grammar'
            }
          />
        </div>
      </div>

      {/* Transformation Log */}
      {transformLogs.length > 0 && (
        <div className="glass-card rounded-2xl p-5 space-y-2.5">
          <h4 className="text-sm font-semibold text-white">Grammar Transformations Applied</h4>
          {transformLogs.map((log, i) => (
            <div key={i} className="p-3 rounded-xl bg-[#0A0B10] border border-[#A79BFF]/25 text-xs">
              <div className="font-semibold text-[#D8D2FF] mb-1">
                {log.kind === 'left-recursion-elimination'
                  ? 'Left Recursion Elimination'
                  : 'Left Factoring'}{' '}
                ({log.nonTerminal})
              </div>
              <div className="font-mono text-red-300/90 space-y-0.5">
                {log.before.map((b, idx) => (
                  <div key={idx}>- {b}</div>
                ))}
              </div>
              <div className="font-mono text-emerald-300 space-y-0.5 mt-1">
                {log.after.map((a, idx) => (
                  <div key={idx}>+ {a}</div>
                ))}
              </div>
              <p className="text-[#8E90A2] mt-1.5">{log.explanation}</p>
            </div>
          ))}
        </div>
      )}

      {/* Raw Text Mode or Numbered Production Table */}
      {rawMode ? (
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-semibold text-white">Edit Grammar as CFG Text</h4>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={14}
            className="w-full rounded-xl bg-[#0A0B10] border border-white/10 p-3 font-mono text-xs text-zinc-200 focus:outline-none focus:border-[#8B7CFF]"
          />
          <button
            type="button"
            onClick={handleApplyRaw}
            className="glass-btn-purple px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
          >
            Apply Grammar Changes
          </button>
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <form onSubmit={handleAddProduction} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newLhs}
              onChange={(e) => setNewLhs(e.target.value)}
              placeholder="Non-terminal (e.g. E)"
              className="bg-[#0A0B10] border border-white/10 rounded-xl px-3 py-2 font-mono text-xs text-white w-44 focus:outline-none focus:border-[#8B7CFF]"
            />
            <span className="text-zinc-500 font-mono">→</span>
            <input
              type="text"
              value={newRhs}
              onChange={(e) => setNewRhs(e.target.value)}
              placeholder="Space-separated RHS (use ε for epsilon)"
              className="flex-1 min-w-[220px] bg-[#0A0B10] border border-white/10 rounded-xl px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#8B7CFF]"
            />
            <button
              type="submit"
              className="glass-btn-purple flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Production</span>
            </button>
          </form>

          <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
                <tr>
                  <th className="py-2 px-3 w-14">#</th>
                  <th className="py-2 px-3 w-40">LHS</th>
                  <th className="py-2 px-3">RHS</th>
                  <th className="py-2 px-3 w-28 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-mono">
                {grammar.productions.map((prod) => (
                  <tr key={prod.id} className="hover:bg-white/[0.025]">
                    <td className="py-2 px-3 text-zinc-500">{prod.id}</td>
                    {editingId === prod.id ? (
                      <>
                        <td className="py-2 px-3">
                          <input
                            value={editLhs}
                            onChange={(e) => setEditLhs(e.target.value)}
                            className="bg-[#0A0B10] border border-[#8B7CFF] rounded px-2 py-1 text-xs text-white w-full"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            value={editRhs}
                            onChange={(e) => setEditRhs(e.target.value)}
                            className="bg-[#0A0B10] border border-[#8B7CFF] rounded px-2 py-1 text-xs text-white w-full"
                          />
                        </td>
                        <td className="py-2 px-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(prod.id)}
                            className="text-emerald-400 hover:underline text-xs cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="text-zinc-400 hover:underline text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 px-3 text-[#C4BBFF] font-semibold">{prod.lhs}</td>
                        <td className="py-2 px-3 text-zinc-200">{prod.rhs.join(' ')}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(prod.id);
                              setEditLhs(prod.lhs);
                              setEditRhs(prod.rhs.join(' '));
                            }}
                            title="Edit production"
                            className="p-1 text-zinc-400 hover:text-white cursor-pointer mr-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(prod.id)}
                            title="Delete production"
                            className="p-1 text-zinc-400 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
        ok
          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
          : 'bg-amber-500/10 border-amber-500/25 text-amber-300'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
      <span>{label}</span>
    </span>
  );
}
