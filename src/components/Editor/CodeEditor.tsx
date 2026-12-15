import { useEffect, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as monacoEditor from 'monaco-editor';
import { Check, Copy, Eraser, RotateCcw, Sparkles } from 'lucide-react';
import type { Diagnostic } from '../../compiler/diagnostics/Diagnostic';
import { registerCyraLanguage } from '../../language/cyra-language';
import { CYRA_SAMPLES, type SampleProgram } from '../../samples/samples';
import { useState } from 'react';

interface CodeEditorProps {
  code: string;
  fileName: string;
  theme: 'dark' | 'light';
  diagnostics: Diagnostic[];
  jumpTarget: { line: number; column: number; nonce: number } | null;
  onChange: (value: string) => void;
  onSelectSample: (sample: SampleProgram) => void;
  onClear: () => void;
  onReset: () => void;
  onTokenize: () => void;
}

export function CodeEditor({
  code,
  fileName,
  theme,
  diagnostics,
  jumpTarget,
  onChange,
  onSelectSample,
  onClear,
  onReset,
  onTokenize,
}: CodeEditorProps) {
  const editorRef = useRef<monacoEditor.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof monacoEditor | null>(null);
  const [cursorPos, setCursorPos] = useState({ line: 1, column: 1 });
  const [copied, setCopied] = useState(false);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    registerCyraLanguage(monaco);
    monaco.editor.setTheme(theme === 'dark' ? 'cyra-dark' : 'cyra-light');

    editor.onDidChangeCursorPosition((e) => {
      setCursorPos({ line: e.position.lineNumber, column: e.position.column });
    });

    // Ctrl+Enter or F5 to compile/tokenize
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onTokenize();
    });
  };

  useEffect(() => {
    if (!monacoRef.current || !editorRef.current) return;
    const model = editorRef.current.getModel();
    if (!model) return;

    const markers: monacoEditor.editor.IMarkerData[] = diagnostics.map((d) => ({
      severity:
        d.severity === 'error'
          ? monacoRef.current!.MarkerSeverity.Error
          : d.severity === 'warning'
            ? monacoRef.current!.MarkerSeverity.Warning
            : monacoRef.current!.MarkerSeverity.Info,
      message: `[${d.code}] ${d.message}`,
      startLineNumber: Math.max(1, d.line),
      startColumn: Math.max(1, d.column),
      endLineNumber: Math.max(1, d.endLine ?? d.line),
      endColumn: Math.max(2, d.endColumn ?? d.column + 1),
    }));

    monacoRef.current.editor.setModelMarkers(model, 'cyra-compiler', markers);
  }, [diagnostics]);

  useEffect(() => {
    if (!jumpTarget || !editorRef.current) return;
    editorRef.current.revealLineInCenter(jumpTarget.line);
    editorRef.current.setPosition({
      lineNumber: jumpTarget.line,
      column: jumpTarget.column,
    });
    editorRef.current.focus();
  }, [jumpTarget]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex flex-col h-full bg-[#101827] border-r border-white/[0.08]">
      {/* Editor Header Bar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#101827] border border-white/[0.08] text-xs font-mono text-slate-200">
            <span className="w-2 h-2 rounded-full bg-[#8B7CFF]" />
            <span className="truncate">{fileName}</span>
          </div>

          <select
            aria-label="Select Sample Program"
            value={CYRA_SAMPLES.find((s) => s.fileName === fileName)?.id ?? ''}
            onChange={(e) => {
              const found = CYRA_SAMPLES.find((s) => s.id === e.target.value);
              if (found) onSelectSample(found);
            }}
            className="bg-[#111827] text-xs text-slate-300 border border-white/[0.09] rounded px-2 py-1 focus:outline-none focus:border-[#8B7CFF] max-w-[210px]"
          >
            <option value="" disabled>
              Load Sample Program...
            </option>
            {CYRA_SAMPLES.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.category}] {s.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onTokenize}
            title="Tokenize Current Source (Ctrl+Enter)"
            className="ide-glass-btn flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-[#38BDF8] hover:text-white cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tokenize</span>
          </button>
          <button
            onClick={handleCopy}
            title="Copy Source Code"
            className="ide-glass-btn flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={onClear}
            title="Clear Editor"
            className="ide-glass-btn flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onReset}
            title="Reset to Default Sample"
            className="ide-glass-btn flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Monaco Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          language="cyra"
          theme={theme === 'dark' ? 'cyra-dark' : 'cyra-light'}
          value={code}
          onChange={(val) => onChange(val ?? '')}
          onMount={handleMount}
          options={{
            fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            fontSize: 13.5,
            lineHeight: 21,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            insertSpaces: true,
            bracketPairColorization: { enabled: true },
            folding: true,
            renderLineHighlight: 'all',
            padding: { top: 12, bottom: 12 },
            smoothScrolling: true,
          }}
        />
      </div>

      {/* Editor Status Strip */}
      <div className="flex items-center justify-between px-3 py-1 bg-[#0E1525] border-t border-white/[0.08] text-[11px] font-mono text-slate-400 shrink-0">
        <div className="flex items-center gap-3">
          <span>CYRA v1.0</span>
          <span>UTF-8</span>
          <span>Spaces: 4</span>
        </div>
        <div className="flex items-center gap-3">
          <span>
            Ln {cursorPos.line}, Col {cursorPos.column}
          </span>
          <span className="text-slate-500">Ctrl+Enter: Tokenize</span>
        </div>
      </div>
    </div>
  );
}
