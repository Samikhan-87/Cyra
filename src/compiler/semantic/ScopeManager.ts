import type { SymbolEntry } from '../symbols/SymbolTable';

export interface ScopeFrame {
  name: string;
  level: number;
  symbols: Map<string, SymbolEntry>;
}

export class ScopeManager {
  private stack: ScopeFrame[] = [];

  constructor() {
    this.pushScope('global');
  }

  public pushScope(name: string): void {
    this.stack.push({
      name,
      level: this.stack.length,
      symbols: new Map(),
    });
  }

  public popScope(): void {
    if (this.stack.length > 1) {
      this.stack.pop();
    }
  }

  public currentScope(): ScopeFrame {
    return this.stack[this.stack.length - 1];
  }

  public declare(name: string, entry: SymbolEntry): boolean {
    const cur = this.currentScope();
    if (cur.symbols.has(name)) {
      return false; // Duplicate in same scope
    }
    cur.symbols.set(name, entry);
    return true;
  }

  public lookup(name: string): SymbolEntry | undefined {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const found = this.stack[i].symbols.get(name);
      if (found) return found;
    }
    return undefined;
  }

  public lookupCurrent(name: string): SymbolEntry | undefined {
    return this.currentScope().symbols.get(name);
  }
}
