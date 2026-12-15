import type { CyraType } from '../parser/AST';

export type SymbolKind = 'module' | 'variable' | 'function' | 'parameter' | 'builtin';

export interface SymbolEntry {
  id: string;
  name: string;
  kind: SymbolKind;
  dataType: CyraType;
  scope: string;
  scopeLevel: number;
  initialValue: string;
  line: number;
  column: number;
  params?: { name: string; dataType: CyraType }[];
}

export class SymbolTable {
  private entries: SymbolEntry[] = [];
  private counter = 0;

  public add(entry: Omit<SymbolEntry, 'id'>): SymbolEntry {
    this.counter++;
    const full: SymbolEntry = {
      id: `SYM-${this.counter}`,
      ...entry,
    };
    this.entries.push(full);
    return full;
  }

  public getAll(): SymbolEntry[] {
    return [...this.entries];
  }

  public getUserSymbols(): SymbolEntry[] {
    return this.entries.filter((e) => e.kind !== 'builtin');
  }

  public clear(): void {
    this.entries = [];
    this.counter = 0;
  }
}
