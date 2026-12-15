export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticPhase = 'lexical' | 'syntax' | 'semantic' | 'ir' | 'optimizer' | 'target';

export interface Diagnostic {
  id: string;
  phase: DiagnosticPhase;
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  lexeme?: string;
  suggestion?: string;
}
