import type {
  BlockNode,
  ExpressionNode,
  FuncDeclNode,
  ProgramNode,
  StatementNode,
} from '../parser/AST';

export interface ExecutionResult {
  output: string[];
  runtimeError: string | null;
  stepsExecuted: number;
  durationMs: number;
}

class ReturnSignal {
  value: unknown;
  constructor(value: unknown) {
    this.value = value;
  }
}

export class CyraInterpreter {
  private output: string[] = [];
  private functions = new Map<string, FuncDeclNode>();
  private scopes: Map<string, unknown>[] = [new Map()];
  private steps = 0;
  private readonly maxSteps = 100_000;
  private startTime = 0;
  private readonly maxDurationMs = 2000;

  private tick(): void {
    this.steps++;
    if (this.steps > this.maxSteps) {
      throw new Error(`Execution limit exceeded (${this.maxSteps.toLocaleString()} steps). Possible infinite loop.`);
    }
    if ((this.steps & 1023) === 0 && performance.now() - this.startTime > this.maxDurationMs) {
      throw new Error(`Execution timed out after ${this.maxDurationMs} ms. Possible infinite loop.`);
    }
  }

  private pushScope(): void {
    this.scopes.push(new Map());
  }

  private popScope(): void {
    if (this.scopes.length > 1) this.scopes.pop();
  }

  private setVar(name: string, val: unknown): void {
    this.scopes[this.scopes.length - 1].set(name, val);
  }

  private updateVar(name: string, val: unknown): void {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i].has(name)) {
        this.scopes[i].set(name, val);
        return;
      }
    }
    this.scopes[this.scopes.length - 1].set(name, val);
  }

  private getVar(name: string): unknown {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i].has(name)) {
        return this.scopes[i].get(name);
      }
    }
    return undefined;
  }

  public execute(ast: ProgramNode): ExecutionResult {
    const startTime = performance.now();
    this.startTime = startTime;
    try {
      for (const mod of ast.modules) {
        for (const stmt of mod.body) {
          this.execStatement(stmt);
        }
      }
      return {
        output: this.output,
        runtimeError: null,
        stepsExecuted: this.steps,
        durationMs: Number((performance.now() - startTime).toFixed(3)),
      };
    } catch (err) {
      if (err instanceof ReturnSignal) {
        return {
          output: this.output,
          runtimeError: null,
          stepsExecuted: this.steps,
          durationMs: Number((performance.now() - startTime).toFixed(3)),
        };
      }
      return {
        output: this.output,
        runtimeError: err instanceof Error ? err.message : String(err),
        stepsExecuted: this.steps,
        durationMs: Number((performance.now() - startTime).toFixed(3)),
      };
    }
  }

  private execBlock(block: BlockNode): void {
    this.pushScope();
    try {
      for (const s of block.statements) {
        this.execStatement(s);
      }
    } finally {
      this.popScope();
    }
  }

  private execStatement(stmt: StatementNode): void {
    this.tick();
    switch (stmt.kind) {
      case 'VariableDeclaration': {
        const val = stmt.initializer ? this.evalExpr(stmt.initializer) : null;
        this.setVar(stmt.name, val);
        break;
      }
      case 'FunctionDeclaration': {
        this.functions.set(stmt.name, stmt);
        break;
      }
      case 'Block': {
        this.execBlock(stmt);
        break;
      }
      case 'GuardStatement': {
        if (Boolean(this.evalExpr(stmt.condition))) {
          this.execBlock(stmt.guardBlock);
        } else if (stmt.fallbackBlock) {
          this.execBlock(stmt.fallbackBlock);
        }
        break;
      }
      case 'WhileStatement': {
        while (Boolean(this.evalExpr(stmt.condition))) {
          this.tick();
          this.execBlock(stmt.body);
        }
        break;
      }
      case 'ForStatement': {
        this.pushScope();
        try {
          if (stmt.initializer) {
            if (stmt.initializer.kind === 'VariableDeclaration') {
              this.execStatement(stmt.initializer);
            } else {
              this.evalExpr(stmt.initializer);
            }
          }
          while (!stmt.condition || Boolean(this.evalExpr(stmt.condition))) {
            this.tick();
            this.execBlock(stmt.body);
            if (stmt.update) {
              this.evalExpr(stmt.update);
            }
          }
        } finally {
          this.popScope();
        }
        break;
      }
      case 'ExpressionStatement': {
        this.evalExpr(stmt.expression);
        break;
      }
    }
  }

  private evalExpr(expr: ExpressionNode): unknown {
    this.tick();
    switch (expr.kind) {
      case 'Literal':
        return expr.value;
      case 'Identifier':
        return this.getVar(expr.name);
      case 'GroupingExpression':
        return this.evalExpr(expr.expression);
      case 'UnaryExpression': {
        const v = this.evalExpr(expr.operand);
        if (expr.operator === 'invert') return !v;
        if (expr.operator === 'drain') return -Number(v);
        return +Number(v);
      }
      case 'UpdateExpression': {
        const cur = Number(this.getVar(expr.operand.name) ?? 0);
        const next = expr.operator === 'bump' ? cur + 1 : cur - 1;
        this.updateVar(expr.operand.name, next);
        return expr.prefix ? next : cur;
      }
      case 'AssignmentExpression': {
        const rhs = this.evalExpr(expr.value);
        this.updateVar(expr.target, rhs);
        return rhs;
      }
      case 'BinaryExpression': {
        const l = this.evalExpr(expr.left);
        const r = this.evalExpr(expr.right);
        switch (expr.operator) {
          case 'boost':
            return typeof l === 'string' || typeof r === 'string'
              ? `${String(l)}${String(r)}`
              : Number(l) + Number(r);
          case 'drain':
            return Number(l) - Number(r);
          case 'amp':
            return Number(l) * Number(r);
          case 'split':
            if (Number(r) === 0) throw new Error('Division by zero.');
            return Number(l) / Number(r);
          case 'rem':
            if (Number(r) === 0) throw new Error('Modulo by zero.');
            return Number(l) % Number(r);
          case 'match':
            return l === r;
          case 'mismatch':
            return l !== r;
          case 'under':
            return Number(l) < Number(r);
          case 'atmost':
            return Number(l) <= Number(r);
          case 'over':
            return Number(l) > Number(r);
          case 'atleast':
            return Number(l) >= Number(r);
          case 'and':
            return Boolean(l) && Boolean(r);
          case 'or':
            return Boolean(l) || Boolean(r);
        }
        return null;
      }
      case 'CallExpression': {
        const args = expr.args.map((a) => this.evalExpr(a));
        if (expr.callee === 'emit') {
          this.output.push(args.map((a) => String(a)).join(' '));
          return null;
        }
        if (expr.callee === 'relay') {
          throw new ReturnSignal(args[0]);
        }
        if (expr.callee === 'span') {
          return String(args[0] ?? '').length;
        }
        if (expr.callee === 'encode') {
          return String(args[0] ?? '');
        }
        if (expr.callee === 'ask') {
          return '<input>';
        }
        const fn = this.functions.get(expr.callee);
        if (!fn) return null;
        this.pushScope();
        try {
          fn.params.forEach((p, idx) => {
            this.setVar(p.name, args[idx]);
          });
          this.execBlock(fn.body);
          return null;
        } catch (sig) {
          if (sig instanceof ReturnSignal) {
            return sig.value;
          }
          throw sig;
        } finally {
          this.popScope();
        }
      }
    }
  }
}
